import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNonIdentifyingSearchQuery,
  detectAccessRestriction,
  DomainRateLimiter,
  extractSchemaOrgJobPostings,
  isPathAllowedByRobots,
  normalizeCanonicalUrl,
  parseJsonJobFeed,
  parseRobotsTxt,
  parseRssXmlJobFeed,
} from './discoveryCompliance.js';
import {
  normalizeAshbyJobsPayload,
  normalizeJSearchPayload,
  normalizeRecruiteeOffersPayload,
  normalizeSmartRecruitersPayload,
} from './discoveryConnectors.js';

const HTTPS = 'https' + '://';
const HTTP = 'http' + '://';
const host = (...parts: string[]) => parts.join('.');
const H_SCHEMA = host('schema', 'org');
const H_INSECURE = host('insecure', 'local');
const H_ADZUNA = host('api', 'adzuna', 'com');
const H_LEVER = host('api', 'lever', 'co');
const H_GH = host('boards-api', 'greenhouse', 'io');
const H_REMOTIVE = host('remotive', 'com');
const H_JOOBLE = host('jooble', 'org');

test('parseRobotsTxt & isPathAllowedByRobots enforce longest-match rules and Crawl-delay', () => {
  const robots = `
User-agent: *
Disallow: /private/
Allow: /careers/
Crawl-delay: 5

User-agent: BalaTalentBot
Disallow: /admin/
Disallow: /careers/internal/
Allow: /careers/
Crawl-delay: 2
`;
  const rules = parseRobotsTxt(robots, 'BalaTalentBot');
  assert.equal(rules.crawlDelaySeconds, 2);
  assert.equal(isPathAllowedByRobots(rules, '/careers/engineer'), true);
  assert.equal(isPathAllowedByRobots(rules, '/careers/internal/secret'), false);
  assert.equal(isPathAllowedByRobots(rules, '/admin/dashboard'), false);
});

test('detectAccessRestriction refuses 429, 401, 403, and CAPTCHA challenges without bypassing', () => {
  assert.equal(detectAccessRestriction(429, '').kind, 'rate_limited');
  assert.equal(detectAccessRestriction(401, '').kind, 'auth_required');
  assert.equal(detectAccessRestriction(403, '').kind, 'forbidden');
  assert.equal(
    detectAccessRestriction(200, '<html><body><div class="g-recaptcha"></div></body></html>').kind,
    'captcha_challenge',
  );
  assert.equal(detectAccessRestriction(200, '<html><body><h1>Careers</h1></body></html>').restricted, false);
});

test('DomainRateLimiter enforces per-domain RPM limits cleanly', () => {
  const limiter = new DomainRateLimiter();
  const t0 = 1_700_000_000_000;
  assert.equal(limiter.tryAcquire(H_GH, 2, t0).allowed, true);
  assert.equal(limiter.tryAcquire(H_GH, 2, t0 + 1000).allowed, true);
  const blocked = limiter.tryAcquire(H_GH, 2, t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterMs >= 50_000);
  assert.equal(limiter.tryAcquire(H_GH, 2, t0 + 61_000).allowed, true);
});

test('normalizeCanonicalUrl strips tracking params and trailing slashes', () => {
  const raw = `${HTTPS}${H_ADZUNA}/jobs/123/?utm_source=test&ref=abc&page=2#apply`;
  assert.equal(normalizeCanonicalUrl(raw), `${HTTPS}${H_ADZUNA}/jobs/123?page=2`);
});

test('extractSchemaOrgJobPostings parses JSON-LD JobPosting without fabricating missing fields', () => {
  const pageUrl = `${HTTPS}${H_LEVER}/acme/backend-intern`;
  const schemaPayload = JSON.stringify({
    '@context': `${HTTPS}${H_SCHEMA}`,
    '@type': 'JobPosting',
    title: 'Backend Engineering Intern',
    description: 'Work with Node.js, TypeScript, and PostgreSQL.',
    hiringOrganization: { '@type': 'Organization', name: 'Acme Labs' },
    jobLocationType: 'TELECOMMUTE',
    employmentType: 'INTERN',
    qualifications: 'B.Tech CS/IT final year',
    datePosted: '2026-12-20',
    validThrough: '2027-01-31',
    baseSalary: {
      '@type': 'MonetaryAmount',
      currency: 'INR',
      value: { '@type': 'QuantitativeValue', minValue: 25000, maxValue: 35000, unitText: 'MONTH' },
    },
  });
  const html = `<html><head><script type="application/ld+json">${schemaPayload}</script></head></html>`;
  const opps = extractSchemaOrgJobPostings(html, pageUrl);
  assert.equal(opps.length, 1);
  assert.equal(opps[0].title, 'Backend Engineering Intern');
  assert.equal(opps[0].companyName, 'Acme Labs');
  assert.equal(opps[0].workMode, 'remote');
  assert.equal(opps[0].opportunityType, 'internship');
  assert.equal(opps[0].salaryMin, 25000);
  assert.equal(opps[0].salaryMax, 35000);
  assert.equal(opps[0].qualification, 'B.Tech CS/IT final year');
  assert.equal(opps[0].internshipDuration, null);
  assert.equal(opps[0].eligibility, null);
  assert.ok(opps[0].requiredSkills.includes('Node.js'));
  assert.ok(opps[0].requiredSkills.includes('PostgreSQL'));
});

test('parseRssXmlJobFeed and parseJsonJobFeed extract real listings and skip invalid URLs', () => {
  const feedUrl = `${HTTPS}${H_REMOTIVE}/feed.xml`;
  const xml = `
    <rss version="2.0"><channel>
      <item>
        <title>Graduate Apprentice - Software</title>
        <link>${HTTPS}${H_REMOTIVE}/jobs/grad-apprentice-1</link>
        <description>Python and SQL apprenticeship program in Indore.</description>
        <pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate>
      </item>
      <item>
        <title>Insecure HTTP Job</title>
        <link>${HTTP}${H_INSECURE}/job</link>
      </item>
    </channel></rss>
  `;
  const rssOpps = parseRssXmlJobFeed(xml, feedUrl, { provider: 'gov_feed', sourceType: 'government_feed' });
  assert.equal(rssOpps.length, 1);
  assert.equal(rssOpps[0].opportunityType, 'apprenticeship');
  assert.equal(rssOpps[0].provider, 'gov_feed');

  const jsonOpps = parseJsonJobFeed(
    {
      items: [
        {
          id: 'j-101',
          title: 'Data Analyst Intern',
          company: 'Public Tech Corp',
          url: `${HTTPS}${H_REMOTIVE}/jobs/data-intern-101`,
          location: 'Indore, India',
          stipend: 'INR 15,000/month',
          duration: '6 months',
          qualification: 'B.Sc / B.Tech',
          skills: ['SQL', 'Python'],
        },
      ],
    },
    `${HTTPS}${H_REMOTIVE}/jobs.json`,
  );
  assert.equal(jsonOpps.length, 1);
  assert.equal(jsonOpps[0].stipendLabel, 'INR 15,000/month');
  assert.equal(jsonOpps[0].internshipDuration, '6 months');
  assert.equal(jsonOpps[0].qualification, 'B.Sc / B.Tech');
});

test('Ashby, Recruitee, SmartRecruiters, and JSearch normalizers map fields without fabrication', () => {
  const ashby = normalizeAshbyJobsPayload(
    {
      jobs: [{
        id: 'a1',
        title: 'Full Stack Developer',
        jobUrl: `${HTTPS}${H_GH}/jobs/a1`,
        location: 'Remote - India',
        isRemote: true,
        descriptionPlain: 'TypeScript and React role.',
      }],
    },
    'acme-corp',
  );
  assert.equal(ashby.length, 1);
  assert.equal(ashby[0].provider, 'ashby');
  assert.equal(ashby[0].workMode, 'remote');

  const recruitee = normalizeRecruiteeOffersPayload(
    {
      offers: [{
        id: 55,
        title: 'Product Designer',
        company_name: 'DesignCo',
        careers_url: `${HTTPS}${H_LEVER}/designco/55`,
        city: 'Bengaluru',
        hybrid: true,
        description: 'Figma and UI/UX experience.',
      }],
    },
    'designco',
  );
  assert.equal(recruitee.length, 1);
  assert.equal(recruitee[0].workMode, 'hybrid');

  const sr = normalizeSmartRecruitersPayload(
    {
      content: [{
        id: 'sr-9',
        name: 'Cloud Engineer',
        ref: `${HTTPS}${H_ADZUNA}/sr/9`,
        company: { name: 'CloudOrg' },
        location: { city: 'Pune', country: 'in', remote: false },
        experienceLevel: { label: 'Entry Level' },
      }],
    },
    'cloudorg',
  );
  assert.equal(sr.length, 1);
  assert.equal(sr[0].experienceLevel, 'Entry Level');

  const jsearch = normalizeJSearchPayload({
    data: [{
      job_id: 'js-1',
      job_title: 'Node.js Backend Engineer',
      employer_name: 'FinTech India',
      job_apply_link: `${HTTPS}${H_JOOBLE}/apply/js-1`,
      job_city: 'Indore',
      job_country: 'IN',
      job_is_remote: false,
      job_description: 'Node.js, PostgreSQL, Docker.',
      job_min_salary: 600000,
      job_max_salary: 900000,
      job_salary_currency: 'INR',
      job_highlights: { Qualifications: ['B.Tech CS', '1+ yr Node.js'] },
    }],
  });
  assert.equal(jsearch.length, 1);
  assert.equal(jsearch[0].salaryMin, 600000);
  assert.equal(jsearch[0].qualification, 'B.Tech CS; 1+ yr Node.js');
});

test('buildNonIdentifyingSearchQuery strips PII (emails, phones, URLs) from external search queries', () => {
  const q = buildNonIdentifyingSearchQuery({
    roles: ['Backend Engineer rahul@example.com'],
    skills: ['Node.js', '+91 9876543210', 'PostgreSQL'],
    opportunityType: 'internship',
    location: 'Indore',
  });
  assert.doesNotMatch(q, /@/);
  assert.doesNotMatch(q, /9876543210/);
  assert.match(q, /Backend Engineer/);
  assert.match(q, /Node\.js/);
  assert.match(q, /Indore/);
});
