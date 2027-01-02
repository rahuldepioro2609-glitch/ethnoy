import assert from 'node:assert/strict';
import test from 'node:test';
import { Writable } from 'node:stream';
import React from 'react';
import { renderToPipeableStream, renderToStaticMarkup } from 'react-dom/server';
import { NgoSiteTemplate } from '../site/NgoSiteTemplate';
import { NgoSubPages, type NgoPageId } from '../site/NgoSubPages';
import type { SiteData } from '../site/InstituteSite';
import { requiredSurfaceForPath } from '../../utils/surfaceNavigation';
import { NgoStudentPortal } from './NgoStudentPortal';

async function renderAsync(element: React.ReactElement): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const writable = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
        callback();
      },
    });
    writable.on('finish', () => resolve(Buffer.concat(chunks).toString('utf8')));
    writable.on('error', reject);
    const { pipe } = renderToPipeableStream(element, {
      onAllReady() {
        pipe(writable);
      },
      onShellError(err) {
        reject(err);
      },
      onError(err) {
        reject(err);
      },
    });
  });
}

const sampleSiteData: SiteData = {
  site: {
    username: 'growindia',
    title: 'GROWINDIA – Education and Social Welfare Foundation',
    tagline: 'Educate • Empower • Uplift',
    about: 'A registered non-profit organization working for education, scholarships, women empowerment, and child welfare.',
    siteTemplate: 'ngo',
    organizationTypeCode: 'ET-002',
    brandingRemoved: false,
    brandingCompany: { name: 'ELTNOY Technology', email: 'support@example.org' },
    socialLinks: {},
    importantLinks: [],
    showSections: {},
    builderContent: {
      instituteName: 'GROWINDIA – Education and Social Welfare Foundation',
      tagline: 'Educate • Empower • Uplift',
      mission: 'To provide quality education, equal opportunities, and social support.',
      impactMetrics: [
        { value: '50,000+', label: 'Students Supported' },
        { value: '5,000+', label: 'Scholarships Provided' },
      ],
      projects: [
        { id: 'p1', title: 'Free Education Programme', description: 'Free schooling and study kits for underserved children.', imageId: '', linkUrl: '' },
      ],
      staffMembers: [
        { id: 's1', name: 'Programme Coordinator', role: 'Operations', imageId: '' },
      ],
    },
  },
  institute: {
    name: 'GROWINDIA – Education and Social Welfare Foundation',
    type: 'NGO / Trust',
    registrationNumber: 'GI/NGO/2024/MP/01786',
    affiliation: 'MSME & NITI Aayog',
    address: 'Plot No. 27, Education Bhawan, Morar Cantt, Gwalior',
    state: 'Madhya Pradesh',
    district: 'Gwalior',
    pinCode: '474006',
    email: 'contact@example.org',
    phone: '+91 08062180615',
    website: '',
    head: { name: 'Director', designation: 'Founder & Director' },
  },
  media: { logo: null, banner: null, gallery: [] },
  notices: [
    { id: 'n1', title: 'Applications Open for Scholarship 2026-27', body: 'Apply online via Student Login.', linkUrl: '', publishedAt: '2026-12-01T00:00:00Z' },
  ],
  examinations: [],
  listings: [],
};

test('NgoSiteTemplate renders Home with GROWINDIA sections, in-page Member/Volunteer registration actions, and Student Login CTAs', () => {
  const html = renderToStaticMarkup(
    React.createElement(NgoSiteTemplate, {
      data: sampleSiteData,
      mediaUrl: (id: string) => `/media/${id}`,
      candidatePortal: '/login/candidate',
    }),
  );
  assert.match(html, /GROWINDIA/);
  assert.doesNotMatch(html, /ELTNOY/i);
  assert.doesNotMatch(html, /bg-\[#1D4ED8\]/);
  assert.match(html, /Donate Now/);
  assert.match(html, /Login/);
  assert.match(html, /Our Mission/);
  assert.match(html, /Our Major Projects/);
  assert.match(html, /Live Portal Counter/);
  assert.match(html, /Become a Member \(Online Registration\)/);
  assert.match(html, /Volunteer Registration &amp; Login Portal/);
  assert.doesNotMatch(html, /Follow Us/);
  assert.match(html, /Scroll to top/);
  assert.match(html, /Scroll to bottom/);
  assert.match(html, /~ /);
  assert.doesNotMatch(html, /href="\/ngo\/volunteer\?site=growindia"/);
  assert.doesNotMatch(html, /href="\/login\/candidate/);
});

test('NgoSubPages renders all 14 inner NGO pages including Donate UPI QR gateway cleanly', async () => {
  const innerPages: Array<Exclude<NgoPageId, 'home'>> = [
    'about',
    'our-story',
    'vision-mission',
    'director-message',
    'legal-status',
    'board-members',
    'our-mission',
    'health-mission',
    'women-empowerment',
    'child-welfare',
    'social-welfare',
    'rural-development',
    'skill-development',
    'health-camps',
    'food-support',
    'community-outreach',
    'emergency-relief',
    'projects',
    'impact',
    'free-education',
    'scholarship',
    'student-login',
    'become-member',
    'verify-member',
    'member-portal',
    'become-partner',
    'apply-partnership',
    'institutional-collaboration',
    'volunteer',
    'apply-volunteer',
    'volunteer-portal',
    'internship',
    'apply-job',
    'crowdfunding',
    'donate',
    'downloads',
    'policies',
    'gallery',
    'notices',
    'contact',
    'privacy',
    'terms',
  ];
  for (const page of innerPages) {
    const html = await renderAsync(
      React.createElement(NgoSubPages, {
        page,
        data: sampleSiteData,
        name: 'GROWINDIA',
        tagline: 'Educate • Empower • Uplift',
        aboutText: 'About GROWINDIA',
        missionText: 'Our Mission',
        visionText: 'Our Vision',
        contactEmail: 'contact@example.org',
        contactPhone: '+91 08062180615',
        whatsappRaw: '9108062180615',
        address: 'Gwalior, MP',
        siteSlug: 'growindia',
        mediaUrl: (id: string) => `/media/${id}`,
        applyScholarshipHref: '/login/candidate?service=scholarship&site=growindia',
        applyFreeEducationHref: '/login/candidate?service=free-education&site=growindia',
        applyJobHref: '/login/candidate?service=job&site=growindia',
        becomeMemberHref: '/login/candidate?service=member&site=growindia',
        volunteerPortalHref: '/ngo/volunteer?site=growindia',
        applyTargetProps: {},
        projects: [{ id: 'p1', title: 'Free Education Programme', description: 'Free classes' }],
        staffMembers: [{ id: 's1', name: 'Coordinator', role: 'Lead' }],
        impactMetrics: [{ value: '50,000+', label: 'Students Supported' }],
        verifiedStats: {
          approvedScholarships: 12,
          approvedFreeEducation: 25,
          approvedJobs: 4,
          approvedMembers: 18,
          verifiedVolunteers: 9,
          publishedNotices: 3,
        },
        paymentGateway: { upiId: '8816876007@jio', upiPayeeName: 'ELTNOY' },
        onNavigatePage: () => undefined,
        onOpenLightbox: () => undefined,
      }),
    );
    assert.ok(html.length > 100, `Expected non-empty HTML for page ${page}`);
    if (page === 'donate') {
      assert.match(html, /Donation Form/);
      assert.match(html, /80G Receipt Available/);
      assert.match(html, /Donate via Razorpay/);
      assert.doesNotMatch(html, /ELTNOY/i);
    }
    if (page === 'crowdfunding') {
      assert.match(html, /Support Real Change, Together!/);
      assert.match(html, /Ongoing/);
      assert.match(html, /Have a Project\? Raise Funds with Grow India!/);
      assert.match(html, /Start a Crowd Funding Campaign/);
    }
    if (page === 'become-member') {
      assert.match(html, /Basic Member/);
      assert.match(html, /Gold Member/);
      assert.match(html, /Platinum Member/);
      assert.match(html, /Lifetime Member/);
    }
    if (page === 'verify-member') {
      assert.match(html, /Member ID Verification Search/);
      assert.match(html, /Search Member ID/);
    }
    if (page === 'member-portal') {
      assert.match(html, /Member Login/);
      assert.match(html, /Login to Member Dashboard/);
    }
  }
});

test('surfaceNavigation routes /ngo/volunteer to the exam surface separately from marketing', () => {
  assert.equal(requiredSurfaceForPath('/ngo/volunteer'), 'exam');
  assert.equal(requiredSurfaceForPath('/i/growindia'), 'marketing');
});

test('NgoStudentPortal honors initialTab and initialProgramType props from post-login CTA redirects', () => {
  const html = renderToStaticMarkup(
    React.createElement(NgoStudentPortal, {
      initialTab: 'applications',
      initialProgramType: 'free_education',
    }),
  );
  assert.match(html, /Submit New Program Application/);
  assert.match(html, /Free Education Programme \(Free\)/);
  assert.match(html, /value="free_education" selected=""/);
});

test('NgoSiteTemplate renders all 17 GROW INDIA homepage sections including Team, Focus Areas, India Map, Donation Banner, Footer, WhatsApp, and Chatbot', () => {
  const html = renderToStaticMarkup(
    React.createElement(NgoSiteTemplate, {
      data: sampleSiteData,
      mediaUrl: (id: string) => `/media/${id}`,
      candidatePortal: '/login/candidate',
    }),
  );
  assert.match(html, /A Registered Non-Profit Organization/);
  assert.match(html, /Homepage image slider/);
  assert.match(html, /Our Impact/);
  assert.match(html, /Apply for Scholarship Test/);
  assert.match(html, /Recruitment &amp; Job Opportunities/);
  assert.match(html, /Become a Volunteer/);
  assert.match(html, /Our Focus Areas/);
  assert.match(html, /Success Stories/);
  assert.match(html, /Our Presence Across India/);
  assert.match(html, /Latest Updates/);
  assert.match(html, /Our Team/);
  assert.match(html, /Programme Coordinator/);
  assert.match(html, /Support a Child&#x27;s Education Today!/);
  assert.match(html, /Building an Educated, Skilled and Compassionate India/);
  assert.match(html, /Chat with us on WhatsApp/);
  assert.match(html, /Scroll to top/);
  assert.doesNotMatch(html, /Hi! How can I help you today\?/);

  const fallbackHtml = renderToStaticMarkup(
    React.createElement(NgoSiteTemplate, {
      data: {
        ...sampleSiteData,
        site: {
          ...sampleSiteData.site,
          builderContent: { ...sampleSiteData.site.builderContent, staffMembers: [] },
        },
      },
      mediaUrl: (id: string) => `/media/${id}`,
      candidatePortal: '/login/candidate',
    }),
  );
  assert.match(fallbackHtml, /Deevan Singh Dhakad/);
  assert.match(fallbackHtml, /Dharmendra Dhakad/);
  assert.match(fallbackHtml, /Mahendra Singh Dhakad/);
  assert.match(fallbackHtml, /Ankit Dhakad/);
  assert.match(fallbackHtml, /Mrs\. Roshni Jaiswal/);
});
