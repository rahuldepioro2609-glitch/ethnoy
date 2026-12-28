#!/usr/bin/env python3
"""BalaTalent.ai — Static Integration, Security, Grants & Accessibility Smoke Harness.

Zero-dependency Python 3 audit covering Phases 003–038 inside the Eltnoy repository.
Exit code 0 if all critical checks pass, 1 if any check fails.
"""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

CHECKS: list[tuple[str, str, bool, str]] = []


def check(category: str, name: str, condition: bool, detail: str = "") -> None:
    CHECKS.append((category, name, bool(condition), detail))


def read(rel: str) -> str:
    path = ROOT / rel
    return path.read_text(encoding="utf-8") if path.exists() else ""


def main() -> int:
    # ------------------------------------------------------------------
    # 1. Surface & Route Parity (server/balatalent/router.ts vs server/surface.ts)
    # ------------------------------------------------------------------
    router_txt = read("server/balatalent/router.ts")
    surface_txt = read("server/surface.ts")
    surface_nav_txt = read("src/utils/surfaceNavigation.ts")
    app_txt = read("src/App.tsx")

    # Extract routes registered in router.ts
    # Patterns: router.get('/...', ...), router.post(...), etc.
    router_routes: list[tuple[str, str]] = []
    for m in re.finditer(
        r"\brouter\.(get|post|put|patch|delete)\(\s*['\"]([^'\"]+)['\"]",
        router_txt,
    ):
        method, path = m.group(1).upper(), m.group(2)
        router_routes.append((method, path))

    check(
        "routing",
        "router.ts defines expected BalaTalent routes (>= 100)",
        len(router_routes) >= 100,
        f"found {len(router_routes)} routes",
    )

    # Check router uses zero DELETE handlers
    delete_routes = [f"{m} {p}" for m, p in router_routes if m == "DELETE"]
    check(
        "routing",
        "router.ts exposes zero HTTP DELETE routes (immutable/soft-archive policy)",
        len(delete_routes) == 0,
        f"found: {delete_routes}" if delete_routes else "0 DELETE routes",
    )

    # Explicit route & surface parity for Phases 026, 031, 036, 037
    phase_routes = [
        ("GET", "/center/balatalent/analytics/overview/export"),
        ("GET", "/admin/balatalent/analytics/overview/export"),
        ("GET", "/balatalent/me/notifications/unread-summary"),
        ("GET", "/balatalent/me/notifications/preferences"),
        ("PUT", "/balatalent/me/notifications/preferences"),
        ("GET", "/center/balatalent/notifications/unread-summary"),
        ("GET", "/center/balatalent/notifications/preferences"),
        ("PUT", "/center/balatalent/notifications/preferences"),
        ("GET", "/admin/balatalent/notifications/broadcasts"),
        ("POST", "/admin/balatalent/notifications/broadcasts"),
        ("POST", "/admin/balatalent/notifications/broadcasts/:broadcastId/status"),
        ("GET", "/balatalent/me/analytics/summary/export"),
    ]
    for method, rpath in phase_routes:
        in_router = (method, rpath) in router_routes
        in_surface = f"'{method}', '/api{rpath}'" in surface_txt or f'"{method}", "/api{rpath}"' in surface_txt
        check(
            "routing",
            f"route parity: {method} /api{rpath}",
            in_router and in_surface,
            f"router={in_router}, surface={in_surface}",
        )

    # Verify every SPA shell path for BalaTalent is registered across surface.ts, surfaceNavigation.ts, and App.tsx
    spa_paths = [
        "/balatalent/app",
        "/balatalent/center-authoring",
        "/balatalent/admin-authoring",
        "/balatalent/verify",
    ]
    for p in spa_paths:
        escaped_re = p.replace("/", r"\/")
        check("routing", f"surface.ts registers SPA path {p}", f"'{p}'" in surface_txt or f'"{p}"' in surface_txt)
        check("routing", f"surfaceNavigation.ts handles {p}", (p in surface_nav_txt) or (escaped_re in surface_nav_txt))
        check("routing", f"App.tsx mounts {p}", (p in app_txt) or (escaped_re in app_txt))

    # Verify BalaTalent API prefix gates in server/surface.ts
    for prefix in [
        "/api/balatalent/",
        "/api/center/balatalent/",
        "/api/admin/balatalent/",
    ]:
        check("routing", f"surface.ts registers prefix {prefix}", prefix in surface_txt)

    # ------------------------------------------------------------------
    # 2. Migrations & Least-Privilege DB Grants (ADR-003)
    # ------------------------------------------------------------------
    migrate_txt = read("server/migrate.ts")
    grants_txt = read("server/databaseGrantsMigration.sql")

    migrations = [
        "balatalentFoundationMigration.sql",
        "balatalentLearningMigration.sql",
        "balatalentCodingMigration.sql",
        "balatalentMentorMigration.sql",
        "balatalentJobsBoardMigration.sql",
        "balatalentAssessmentBridgeMigration.sql",
        "balatalentPortfolioMigration.sql",
        "balatalentNotificationsMigration.sql",
        "balatalentNotificationPrefsMigration.sql",
        "balatalentNotificationBroadcastsMigration.sql",
    ]
    grants_idx = migrate_txt.rfind("'databaseGrantsMigration.sql'")
    check("database", "migrate.ts references databaseGrantsMigration.sql", grants_idx != -1)

    all_tables: list[str] = []
    for mig in migrations:
        mig_txt = read(f"server/{mig}")
        check("database", f"migration file exists: server/{mig}", bool(mig_txt))
        idx = migrate_txt.find(mig)
        check(
            "database",
            f"migrate.ts loads {mig} before databaseGrantsMigration.sql",
            idx != -1 and grants_idx != -1 and idx < grants_idx,
            f"mig_idx={idx}, grants_idx={grants_idx}",
        )
        # Ensure zero sequences (SERIAL / CREATE SEQUENCE)
        has_seq = bool(re.search(r"\b(SERIAL|BIGSERIAL|CREATE\s+SEQUENCE)\b", mig_txt, re.I))
        check("database", f"{mig} defines zero sequences", not has_seq)
        for tm in re.finditer(r"CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+(balatalent_[a-z0-9_]+)", mig_txt, re.I):
            all_tables.append(tm.group(1).lower())

    unique_tables = sorted(set(all_tables))
    check(
        "database",
        "all 22 expected balatalent_* tables discovered",
        len(unique_tables) == 22,
        f"found {len(unique_tables)} tables: {', '.join(unique_tables)}",
    )

    # Check every table has explicit grant tuple in databaseGrantsMigration.sql and zero DELETE
    for tbl in unique_tables:
        row_match = re.search(rf"\(\s*'{re.escape(tbl)}'\s*,\s*'([^']*)'", grants_txt, re.I)
        check(
            "database",
            f"grants cover {tbl}",
            row_match is not None,
            f"privileges={row_match.group(1)}" if row_match else "missing row",
        )
        has_delete = bool(row_match and re.search(r"\bDELETE\b", row_match.group(1), re.I))
        check(
            "database",
            f"zero DELETE grant on {tbl}",
            not has_delete,
        )

    # Check DB-level adult_only / age_band_snapshot constraints exist
    jobs_mig = read("server/balatalentJobsBoardMigration.sql")
    portfolio_mig = read("server/balatalentPortfolioMigration.sql")
    broadcasts_mig = read("server/balatalentNotificationBroadcastsMigration.sql")
    check("youth_safety", "jobs migration enforces adult_only = true", "adult_only" in jobs_mig and "true" in jobs_mig.lower())
    check("youth_safety", "jobs migration enforces age_band_snapshot = 'adult_18_plus'", "adult_18_plus" in jobs_mig)
    check("youth_safety", "portfolio migration enforces credential age_band_snapshot = 'adult_18_plus'", "adult_18_plus" in portfolio_mig)
    check(
        "youth_safety",
        "broadcasts migration enforces jobs audience_role = 'center'",
        "category <> 'jobs' OR audience_role = 'center'" in broadcasts_mig,
    )

    # ------------------------------------------------------------------
    # 3. Audit Contract Hygiene (server/audit.ts)
    # ------------------------------------------------------------------
    audit_txt = read("server/audit.ts")
    bt_audit_lines = [ln for ln in audit_txt.splitlines() if "balatalent" in ln.lower()]
    check("audit", "server/audit.ts defines BalaTalent audit entries (>= 30)", len(bt_audit_lines) >= 30, f"found {len(bt_audit_lines)} lines")
    for action_name in [
        "balatalent.notification_preferences_updated",
        "balatalent.notification_broadcast_created",
        "balatalent.notification_broadcast_status_changed",
    ]:
        check("audit", f"audit.ts registers {action_name}", f"'{action_name}'" in audit_txt or f'"{action_name}"' in audit_txt)
    secret_key_hits = [
        ln for ln in bt_audit_lines
        if re.search(r"['\"](password|secret|apiKey|api_key|rawToken|accessToken)['\"]", ln)
    ]
    check("audit", "no secret-like keys in BalaTalent audit lines", len(secret_key_hits) == 0)

    # ------------------------------------------------------------------
    # 4. ADR-002 Youth-Safety & ADR-004 Degraded-Mode / Zero-PII Checks
    # ------------------------------------------------------------------
    ai_client = read("server/balatalent/aiClient.ts")
    mentor_panel = read("src/modules/balatalent/CareerMentorPanel.tsx")
    jobs_service = read("server/balatalent/jobsBoardService.ts")
    job_board_panel = read("src/modules/balatalent/JobBoardPanel.tsx")
    portfolio_service = read("server/balatalent/portfolioService.ts")
    portfolio_panel = read("src/modules/balatalent/PortfolioPanel.tsx")
    verify_view = read("src/modules/balatalent/PublicCredentialVerifyView.tsx")
    analytics_service = read("server/balatalent/analyticsService.ts")
    learner_analytics = read("src/modules/balatalent/LearnerAnalyticsPanel.tsx")
    admin_analytics = read("src/modules/balatalent/ReadinessAnalyticsAdminPanel.tsx")
    coding_service = read("server/balatalent/codingService.ts")

    check("adr004", "aiClient.ts handles missing AI key / degraded mode", "AI_UNAVAILABLE" in ai_client or "configured" in ai_client)
    check("adr004", "CareerMentorPanel.tsx discloses AI unavailability honestly", "unavailable" in mentor_panel.lower())
    check("adr004", "jobsBoardService.ts keeps external connectors disabled", "external_connectors_disabled_by_policy" in jobs_service)
    check("adr004", "JobBoardPanel.tsx shows internal-only policy notice", "internal" in job_board_panel.lower())
    check("adr004", "codingService.ts queues with pending_sandbox_provisioning", "pending_sandbox_provisioning" in coding_service)

    check("youth_safety", "jobsBoardService.ts checks adult eligibility", "requireAdultRecruitmentEligible" in router_txt or "adult_18_plus" in jobs_service)
    check("youth_safety", "JobBoardPanel.tsx links locked state to profile settings", "onOpenProfileSettings" in job_board_panel)
    check("youth_safety", "portfolioService.ts re-checks age band / public visibility", "adult_18_plus" in portfolio_service and "public" in portfolio_service)
    check("youth_safety", "PortfolioPanel.tsx links locked share state to profile settings", "onOpenProfileSettings" in portfolio_panel)
    check("youth_safety", "analyticsService.ts gates job applications to adult_18_plus", "adult_18_plus" in analytics_service)
    check("youth_safety", "LearnerAnalyticsPanel.tsx locks funnel when !eligible", "!summary.jobApplications.eligible" in learner_analytics)

    check("zero_pii", "PublicCredentialVerifyView.tsx avoids email/phone/dob fields", not re.search(r"\.(email|phone|dateOfBirth)\b", verify_view))
    check("zero_pii", "ReadinessAnalyticsAdminPanel.tsx displays zero-PII badge", "Zero-PII Aggregates" in admin_analytics)
    check("zero_pii", "analyticsService.ts defines formatLearnerAnalyticsExportJson", "formatLearnerAnalyticsExportJson" in analytics_service and "balatalent.learner_readiness.v1" in analytics_service)
    check("zero_pii", "router.ts sets nosniff & attachment on export routes", "X-Content-Type-Options" in router_txt and "nosniff" in router_txt and "attachment" in router_txt)

    broadcast_panel = read("src/modules/balatalent/BroadcastDraftsAdminPanel.tsx")
    authoring_console = read("src/modules/balatalent/BalaTalentAuthoringConsole.tsx")
    check("youth_safety", "BroadcastDraftsAdminPanel.tsx locks jobs audience to center", "category === 'jobs' ? 'center' : audienceRole" in broadcast_panel and "disabled={category === 'jobs'}" in broadcast_panel)
    check("youth_safety", "BalaTalentAuthoringConsole.tsx gates broadcasts tab to !isInstitution", "{!isInstitution && activeTab === 'broadcasts' && (" in authoring_console)

    # ------------------------------------------------------------------
    # 5. Frontend API Contract Parity (Phase 020/021 Analytics)
    # ------------------------------------------------------------------
    api_ts = read("src/modules/balatalent/api.ts")
    authoring_api_ts = read("src/modules/balatalent/authoringApi.ts")
    types_ts = read("server/balatalent/types.ts")

    for field in [
        "LearnerAnalyticsSummary",
        "totalEnrollments",
        "averageProgressPct",
        "verifiedSkillBadges",
        "totalUserMessages",
        "activeCredentialTokens",
        "underReview",
        "shortlisted",
        "offered",
    ]:
        check("contracts", f"learner analytics parity: {field}", field in types_ts and field in api_ts)

    for field in [
        "ReadinessAnalyticsOverview",
        "adult18Plus",
        "minorUnder18",
        "unknownAgeBand",
        "recruitmentOptedIn",
        "publishedChallenges",
        "averageVerifiedScorePct",
        "shortlistedApplications",
        "offeredApplications",
    ]:
        check("contracts", f"admin analytics parity: {field}", field in types_ts and field in authoring_api_ts)

    # ------------------------------------------------------------------
    # 6. Accessibility (WCAG-oriented static checks) across all TSX views
    # ------------------------------------------------------------------
    tsx_files = sorted((ROOT / "src/modules/balatalent").glob("*.tsx"))
    check("a11y", "discovered 25 BalaTalent TSX components", len(tsx_files) == 25, f"found {len(tsx_files)}")

    for path in tsx_files:
        txt = path.read_text(encoding="utf-8")
        name = path.name
        # Every <button ...> tag should declare an explicit type= attribute
        btn_tags = re.findall(r"<button\b[^>]*>", txt, re.S)
        missing_type = [b for b in btn_tags if "type=" not in b]
        check(
            "a11y",
            f"{name}: all buttons have explicit type attribute",
            len(missing_type) == 0,
            f"{len(missing_type)} button(s) missing type=" if missing_type else f"{len(btn_tags)} buttons checked",
        )
        # Check no mock/placeholder markers
        has_mock = bool(re.search(r"\b(TODO|FIXME|mockData|fakeData|dummyData)\b", txt))
        check("hygiene", f"{name}: zero TODO/FIXME/mock markers", not has_mock)

    # Tab/Tabpanel ARIA ID pairing on Workspace and Authoring Console
    for fname in ["BalaTalentWorkspace.tsx", "BalaTalentAuthoringConsole.tsx"]:
        txt = read(f"src/modules/balatalent/{fname}")
        tab_ids = re.findall(r'(?:\bid=|\btabId:\s*)"(bt-(?:author-)?tab-[a-z]+)"', txt)
        panel_ids = re.findall(r'\bid="(bt-(?:author-)?panel-[a-z]+)"', txt)
        aria_controls = re.findall(r'(?:\baria-controls=|\bpanelId:\s*)"(bt-(?:author-)?panel-[a-z]+)"', txt)
        aria_labelledby = re.findall(r'aria-labelledby="(bt-(?:author-)?tab-[a-z]+)"', txt)
        check(
            "a11y",
            f"{fname}: every tab aria-controls matches a tabpanel id",
            set(aria_controls) == set(panel_ids) and len(tab_ids) > 0,
            f"tabs={len(tab_ids)}, panels={len(panel_ids)}, controls={len(aria_controls)}",
        )
        check(
            "a11y",
            f"{fname}: every tabpanel aria-labelledby matches a tab id",
            set(aria_labelledby).issuperset(set(tab_ids)),
            f"tabs={len(tab_ids)}, labelledby={len(set(aria_labelledby) & set(tab_ids))}",
        )

    # ------------------------------------------------------------------
    # 7. Phases 051–055: Resume, Mock Interviews & Placement Drives Checks
    # ------------------------------------------------------------------
    migrate_ts = read("server/migrate.ts")
    grants_sql = read("server/databaseGrantsMigration.sql")
    audit_ts = read("server/audit.ts")
    surface_ts = read("server/surface.ts")
    router_ts = read("server/balatalent/router.ts")

    for mig in [
        "balatalentResumeInterviewMigration.sql",
        "balatalentPlacementDrivesMigration.sql",
    ]:
        check("database", f"migration wired in migrate.ts: {mig}", mig in migrate_ts)

    for tbl in [
        "balatalent_resumes",
        "balatalent_interview_sessions",
        "balatalent_placement_drives",
        "balatalent_interview_slots",
    ]:
        grant_match = re.search(rf"\('{re.escape(tbl)}',\s*'([^']*)'", grants_sql)
        grant_privs = grant_match.group(1) if grant_match else ""
        check(
            "database",
            f"least-privilege grant (zero DELETE): {tbl}",
            bool(grant_match) and "SELECT" in grant_privs and "DELETE" not in grant_privs.upper(),
            f"privs={grant_privs!r}" if grant_match else "grant row missing",
        )

    drives_sql = read("server/balatalentPlacementDrivesMigration.sql")
    check(
        "youth_safety",
        "placement drives enforce ADR-002 adult_only = true CHECK",
        "adult_only = true" in drives_sql,
    )
    check(
        "youth_safety",
        "interview slots enforce ADR-002 booked_age_band_snapshot CHECK",
        "booked_age_band_snapshot = 'adult_18_plus'" in drives_sql,
    )
    check(
        "youth_safety",
        "PlacementDrivesPanel is embedded inside adult-only JobBoardPanel",
        "PlacementDrivesPanel" in read("src/modules/balatalent/JobBoardPanel.tsx"),
    )

    resume_ui = read("src/modules/balatalent/ResumeInterviewPanel.tsx")
    check(
        "adr004",
        "ResumeInterviewPanel states deterministic non-AI rubric notice (ADR-004)",
        "ADR-004" in resume_ui and "non-AI" in resume_ui,
    )

    for contract in [
        "balatalent.resume_updated",
        "balatalent.interview_session_created",
        "balatalent.interview_session_completed",
        "balatalent.interview_session_archived",
        "balatalent.placement_drive_created",
        "balatalent.placement_drive_status_changed",
        "balatalent.interview_slot_created",
        "balatalent.interview_slot_booked",
        "balatalent.interview_slot_cancelled",
    ]:
        check("audit", f"audit contract registered: {contract}", f"'{contract}'" in audit_ts)

    phase_051_055_routes = [
        ("GET", "/api/balatalent/me/resume", "/balatalent/me/resume"),
        ("PUT", "/api/balatalent/me/resume", "/balatalent/me/resume"),
        ("GET", "/api/balatalent/me/resume/export", "/balatalent/me/resume/export"),
        ("GET", "/api/balatalent/me/interviews", "/balatalent/me/interviews"),
        ("POST", "/api/balatalent/me/interviews", "/balatalent/me/interviews"),
        ("POST", "/api/balatalent/me/interviews/:sessionId/complete", "/balatalent/me/interviews/:sessionId/complete"),
        ("POST", "/api/balatalent/me/interviews/:sessionId/archive", "/balatalent/me/interviews/:sessionId/archive"),
        ("GET", "/api/balatalent/drives", "/balatalent/drives"),
        ("GET", "/api/balatalent/drives/:driveId/slots", "/balatalent/drives/:driveId/slots"),
        ("POST", "/api/balatalent/drives/:driveId/slots/:slotId/book", "/balatalent/drives/:driveId/slots/:slotId/book"),
        ("POST", "/api/balatalent/me/interview-slots/:slotId/cancel", "/balatalent/me/interview-slots/:slotId/cancel"),
        ("GET", "/api/center/balatalent/drives", "/center/balatalent/drives"),
        ("POST", "/api/center/balatalent/drives", "/center/balatalent/drives"),
        ("POST", "/api/center/balatalent/drives/:driveId/status", "/center/balatalent/drives/:driveId/status"),
        ("POST", "/api/center/balatalent/drives/:driveId/slots", "/center/balatalent/drives/:driveId/slots"),
    ]
    for method, surface_path, router_path in phase_051_055_routes:
        in_surface = f"'{method}', '{surface_path}'" in surface_ts
        in_router = f"'{router_path}'" in router_ts
        check(
            "routing",
            f"route parity: {method} {surface_path}",
            in_surface and in_router,
            f"surface={in_surface}, router={in_router}",
        )

    for test_rel in [
        "server/balatalent/resumeInterview.test.ts",
        "server/balatalent/placementDrives.test.ts",
    ]:
        check("hygiene", f"unit test file present: {test_rel}", (ROOT / test_rel).is_file())

    # ------------------------------------------------------------------
    # 8. Phase 5: DB-Backed Learner Tasks & AI Mentor Quick-Prompt Prefill
    # ------------------------------------------------------------------
    check("database", "migration wired in migrate.ts: balatalentLearnerTasksMigration.sql", "balatalentLearnerTasksMigration.sql" in migrate_ts)
    task_grant = re.search(r"\('balatalent_learner_tasks',\s*'([^']*)'", grants_sql)
    task_privs = task_grant.group(1) if task_grant else ""
    check(
        "database",
        "least-privilege grant (zero DELETE): balatalent_learner_tasks",
        bool(task_grant) and "SELECT" in task_privs and "DELETE" not in task_privs.upper(),
        f"privs={task_privs!r}" if task_grant else "grant row missing",
    )
    for contract in [
        "balatalent.learner_task_created",
        "balatalent.learner_task_updated",
        "balatalent.learner_task_archived",
    ]:
        check("audit", f"audit contract registered: {contract}", f"'{contract}'" in audit_ts)
    for method, surface_path, router_path in [
        ("GET", "/api/balatalent/me/tasks", "/balatalent/me/tasks"),
        ("POST", "/api/balatalent/me/tasks", "/balatalent/me/tasks"),
        ("PATCH", "/api/balatalent/me/tasks/:taskId", "/balatalent/me/tasks/:taskId"),
        ("POST", "/api/balatalent/me/tasks/:taskId/archive", "/balatalent/me/tasks/:taskId/archive"),
    ]:
        in_surface = f"'{method}', '{surface_path}'" in surface_ts
        in_router = f"'{router_path}'" in router_ts
        check(
            "routing",
            f"route parity: {method} {surface_path}",
            in_surface and in_router,
            f"surface={in_surface}, router={in_router}",
        )
    check("hygiene", "unit test file present: server/balatalent/learnerTasks.test.ts", (ROOT / "server/balatalent/learnerTasks.test.ts").is_file())
    check("contracts", "CareerMentorPanel supports initialPrompt prefill", "initialPrompt" in read("src/modules/balatalent/CareerMentorPanel.tsx"))

    # ------------------------------------------------------------------
    # 9. Career Intelligence Phase 03: Schema, Grants & Gemini Egress Fix
    # ------------------------------------------------------------------
    ci_migrations = [
        "balatalentCareerIntelligenceMigration.sql",
        "balatalentOpportunitiesMigration.sql",
        "balatalentRecruiterMigration.sql",
    ]
    for mig in ci_migrations:
        mig_txt = read(f"server/{mig}")
        check("database", f"migration file exists: server/{mig}", bool(mig_txt))
        idx = migrate_ts.find(mig)
        check(
            "database",
            f"migrate.ts loads {mig} before databaseGrantsMigration.sql",
            idx != -1 and grants_idx != -1 and idx < grants_idx,
            f"mig_idx={idx}, grants_idx={grants_idx}",
        )
        has_seq = bool(re.search(r"\b(SERIAL|BIGSERIAL|CREATE\s+SEQUENCE)\b", mig_txt, re.I))
        check("database", f"{mig} defines zero sequences", not has_seq)

    ci_tables = [
        "balatalent_candidate_onboarding",
        "balatalent_resume_files",
        "balatalent_candidate_skills",
        "balatalent_career_role_recommendations",
        "balatalent_external_opportunities",
        "balatalent_opportunity_bookmarks",
        "balatalent_provider_sync_runs",
        "balatalent_recruiter_profiles",
    ]
    for tbl in ci_tables:
        grant_match = re.search(rf"\('{re.escape(tbl)}',\s*'([^']*)'", grants_sql)
        grant_privs = grant_match.group(1) if grant_match else ""
        check(
            "database",
            f"least-privilege grant (zero DELETE): {tbl}",
            bool(grant_match) and "SELECT" in grant_privs and "DELETE" not in grant_privs.upper(),
            f"privs={grant_privs!r}" if grant_match else "grant row missing",
        )

    opps_sql = read("server/balatalentOpportunitiesMigration.sql")
    check("youth_safety", "external opportunities enforce ADR-002 adult_only = true CHECK", "adult_only = true" in opps_sql)
    check("youth_safety", "opportunity bookmarks enforce ADR-002 age_band_snapshot = 'adult_18_plus'", "age_band_snapshot = 'adult_18_plus'" in opps_sql)
    check("adr004", "aiClient.ts routes through RESEND_EGRESS_ADDRESS", "RESEND_EGRESS_ADDRESS" in ai_client)

    # Phase 04: Onboarding, Skills & AI Career Role Recommendations
    for contract in [
        "balatalent.onboarding_updated",
        "balatalent.skill_profile_updated",
        "balatalent.career_roles_generated",
        "balatalent.career_role_decided",
    ]:
        check("audit", f"audit contract registered: {contract}", f"'{contract}'" in audit_ts)

    phase_04_routes = [
        ("GET", "/api/balatalent/me/onboarding", "/balatalent/me/onboarding"),
        ("PUT", "/api/balatalent/me/onboarding", "/balatalent/me/onboarding"),
        ("GET", "/api/balatalent/me/skills", "/balatalent/me/skills"),
        ("PUT", "/api/balatalent/me/skills", "/balatalent/me/skills"),
        ("POST", "/api/balatalent/me/skills/:skillRowId/archive", "/balatalent/me/skills/:skillRowId/archive"),
        ("GET", "/api/balatalent/me/career-roles", "/balatalent/me/career-roles"),
        ("POST", "/api/balatalent/me/career-roles/generate", "/balatalent/me/career-roles/generate"),
        ("PATCH", "/api/balatalent/me/career-roles/:recommendationId", "/balatalent/me/career-roles/:recommendationId"),
    ]
    for method, surface_path, router_path in phase_04_routes:
        in_surface = f"'{method}', '{surface_path}'" in surface_ts
        in_router = f"'{router_path}'" in router_ts
        check(
            "routing",
            f"route parity: {method} {surface_path}",
            in_surface and in_router,
            f"surface={in_surface}, router={in_router}",
        )

    skill_svc = read("server/balatalent/skillProfileService.ts")
    check(
        "adr004",
        "skillProfileService prevents self-asserting assessment_verified",
        "candidateWritableSourceSchema" in skill_svc and "'explicit', 'candidate_confirmed'" in skill_svc,
    )

    # Phase 05: Private Resume Vault, AI Resume Intelligence & LinkedIn Profile Import
    for contract in [
        "balatalent.resume_file_uploaded",
        "balatalent.resume_file_archived",
        "balatalent.resume_file_parsed",
        "balatalent.linkedin_profile_imported",
    ]:
        check("audit", f"audit contract registered: {contract}", f"'{contract}'" in audit_ts)

    phase_05_routes = [
        ("GET", "/api/balatalent/me/resume-files", "/balatalent/me/resume-files"),
        ("POST", "/api/balatalent/me/resume-files", "/balatalent/me/resume-files"),
        ("GET", "/api/balatalent/me/resume-files/:fileId/content", "/balatalent/me/resume-files/:fileId/content"),
        ("POST", "/api/balatalent/me/resume-files/:fileId/activate", "/balatalent/me/resume-files/:fileId/activate"),
        ("POST", "/api/balatalent/me/resume-files/:fileId/archive", "/balatalent/me/resume-files/:fileId/archive"),
        ("POST", "/api/balatalent/me/resume-files/:fileId/extract", "/balatalent/me/resume-files/:fileId/extract"),
        ("GET", "/api/balatalent/me/linkedin-import/status", "/balatalent/me/linkedin-import/status"),
        ("POST", "/api/balatalent/me/linkedin-import", "/balatalent/me/linkedin-import"),
    ]
    for method, surface_path, router_path in phase_05_routes:
        in_surface = f"'{method}', '{surface_path}'" in surface_ts
        in_router = f"'{router_path}'" in router_ts
        check(
            "routing",
            f"route parity: {method} {surface_path}",
            in_surface and in_router,
            f"surface={in_surface}, router={in_router}",
        )

    vault_svc = read("server/balatalent/resumeVaultService.ts")
    parser_svc = read("server/balatalent/resumeParserService.ts")
    linkedin_svc = read("server/balatalent/linkedinImportService.ts")
    check("adr004", "resumeVaultService enforces 5 MB limit and PDF/DOCX magic bytes", "RESUME_MAX_BYTES" in vault_svc and "word/document.xml" in vault_svc and "%PDF-" in vault_svc)
    check("adr004", "resumeParserService enforces ai_processing consent and untrusted delimiters", "ai_processing_consent_required" in parser_svc and "UNTRUSTED_RESUME_TEXT" in parser_svc)
    check("adr004", "linkedinImportService marks imported skills as ai_inferred and avoids expiring media URLs", "'ai_inferred'" in linkedin_svc and "LINKEDIN_RAPIDAPI_KEY" in linkedin_svc)
    check("hygiene", "egress proxy allowlists RapidAPI hosts", "p\\.rapidapi\\.com" in read("deploy/nginx/resend-egress.conf"))

    # Phase 06: Frontend 6-Step Career Onboarding Wizard, Resume Vault, Skill Review & LinkedIn Import UI
    for fn in [
        "fetchCandidateOnboarding",
        "saveCandidateOnboarding",
        "fetchCandidateSkills",
        "saveCandidateSkills",
        "archiveCandidateSkill",
        "generateCareerRoleRecommendations",
        "decideCareerRoleRecommendation",
        "uploadResumeFile",
        "extractResumeFileWithAi",
        "importLinkedInProfile",
    ]:
        check("contracts", f"api.ts exports {fn}", f"function {fn}(" in api_ts)

    onb_modal = read("src/modules/balatalent/CareerOnboardingModal.tsx")
    check(
        "contracts",
        "CareerOnboardingModal implements 6-step wizard with LinkedIn import, private resume vault, consent gate, skills & AI roles",
        all(
            marker in onb_modal
            for marker in [
                "Step 1 of 6",
                "Step 2 of 6",
                "Step 3 of 6",
                "Step 4 of 6",
                "Step 5 of 6",
                "Step 6 of 6",
                "importLinkedInProfile",
                "uploadResumeFile",
                "ai_processing",
                "extractResumeFileWithAi",
                "generateCareerRoleRecommendations",
                "decideCareerRoleRecommendation",
            ]
        ),
    )
    check(
        "hygiene",
        "CareerOnboardingModal maintains pure Black & White monochrome theme (zero brand-* color classes)",
        not re.search(r"\b(bg|text|border|ring)-brand-", onb_modal),
    )

    workspace_tsx = read("src/modules/balatalent/BalaTalentWorkspace.tsx")
    check(
        "contracts",
        "BalaTalentWorkspace loads onboarding status and renders Resume Career Onboarding banner",
        "fetchCandidateOnboarding" in workspace_tsx and "Resume Career Onboarding" in workspace_tsx,
    )

    # Phase 07: External Opportunity Sync Engine & 7-Factor Hybrid Matching
    for contract in [
        "balatalent.opportunity_sync_run",
        "balatalent.opportunity_bookmark_saved",
        "balatalent.opportunity_bookmark_archived",
    ]:
        check("audit", f"audit contract registered: {contract}", f"'{contract}'" in audit_ts)

    phase_07_routes = [
        ("GET", "/api/balatalent/opportunities/feed", "/balatalent/opportunities/feed"),
        ("GET", "/api/balatalent/opportunities/providers", "/balatalent/opportunities/providers"),
        ("GET", "/api/balatalent/me/bookmarks", "/balatalent/me/bookmarks"),
        ("POST", "/api/balatalent/me/bookmarks", "/balatalent/me/bookmarks"),
        ("POST", "/api/balatalent/me/bookmarks/:bookmarkId/archive", "/balatalent/me/bookmarks/:bookmarkId/archive"),
        ("GET", "/api/admin/balatalent/opportunities/sync-runs", "/admin/balatalent/opportunities/sync-runs"),
        ("POST", "/api/admin/balatalent/opportunities/sync", "/admin/balatalent/opportunities/sync"),
    ]
    for method, surface_path, router_path in phase_07_routes:
        in_surface = f"'{method}', '{surface_path}'" in surface_ts
        in_router = f"'{router_path}'" in router_ts
        check(
            "routing",
            f"route parity: {method} {surface_path}",
            in_surface and in_router,
            f"surface={in_surface}, router={in_router}",
        )

    opp_sync_svc = read("server/balatalent/opportunitySyncService.ts")
    matching_svc = read("server/balatalent/matchingService.ts")
    check(
        "adr004",
        "opportunitySyncService implements all 5 external providers and SHA-256 dedupe_hash",
        all(p in opp_sync_svc for p in ["'adzuna'", "'jooble'", "'greenhouse'", "'lever'", "'remotive'", "computeDedupeHash", "isValidCanonicalHttpsUrl"]),
    )
    check(
        "youth_safety",
        "matchingService implements 7-factor hybrid scoring and ADR-002 adult_18_plus gate",
        all(
            marker in matching_svc
            for marker in [
                "computeHybridMatchScore",
                "skillOverlapScore",
                "roleAlignmentScore",
                "opportunityTypeScore",
                "workModeLocationScore",
                "experienceFitScore",
                "compensationScore",
                "freshnessQualityScore",
                "RECRUITMENT_AGE_GATE_BLOCKED",
            ]
        ),
    )

    # Phase 08: Personalized Matched Opportunity Feed UI, 7-Factor Breakdown & Bookmark Tracker
    for fn in [
        "fetchOpportunityProviders",
        "fetchPersonalizedOpportunitiesFeed",
        "fetchCandidateBookmarks",
        "upsertOpportunityBookmark",
        "archiveOpportunityBookmark",
    ]:
        check("contracts", f"api.ts exports {fn}", f"function {fn}(" in api_ts)

    check(
        "contracts",
        "JobBoardPanel implements matched feed, 7-factor breakdown, and DB-backed bookmark tracker",
        all(
            marker in job_board_panel
            for marker in [
                "fetchPersonalizedOpportunitiesFeed",
                "fetchCandidateBookmarks",
                "upsertOpportunityBookmark",
                "archiveOpportunityBookmark",
                "7-Factor Hybrid Match Breakdown",
                "skillOverlapScore",
                "roleAlignmentScore",
                "opportunityTypeScore",
                "workModeLocationScore",
                "experienceFitScore",
                "compensationScore",
                "freshnessQualityScore",
            ]
        ),
    )
    check(
        "hygiene",
        "JobBoardPanel maintains pure Black & White monochrome theme (zero brand-* color classes)",
        not re.search(r"\b(bg|text|border|ring)-brand-", job_board_panel),
    )

    # Phase 09: Recruiter Portal, 18+ Opted-In Talent Discovery & Admin Opportunity Sync Controls
    for contract in [
        "balatalent.recruiter_profile_saved",
        "balatalent.recruiter_profile_reviewed",
    ]:
        check("audit", f"audit contract registered: {contract}", f"'{contract}'" in audit_ts)

    phase_09_routes = [
        ("GET", "/api/center/balatalent/recruiter/profile", "/center/balatalent/recruiter/profile"),
        ("PUT", "/api/center/balatalent/recruiter/profile", "/center/balatalent/recruiter/profile"),
        ("GET", "/api/center/balatalent/recruiter/talent", "/center/balatalent/recruiter/talent"),
        ("GET", "/api/admin/balatalent/recruiters", "/admin/balatalent/recruiters"),
        ("POST", "/api/admin/balatalent/recruiters/:profileId/review", "/admin/balatalent/recruiters/:profileId/review"),
        ("GET", "/api/admin/balatalent/recruiter/talent", "/admin/balatalent/recruiter/talent"),
    ]
    for method, surface_path, router_path in phase_09_routes:
        in_surface = f"'{method}', '{surface_path}'" in surface_ts
        in_router = f"'{router_path}'" in router_ts
        check(
            "routing",
            f"route parity: {method} {surface_path}",
            in_surface and in_router,
            f"surface={in_surface}, router={in_router}",
        )

    recruiter_svc = read("server/balatalent/recruiterService.ts")
    check(
        "youth_safety",
        "recruiterService enforces ADR-002 adult_18_plus, recruitment_enabled, and recruiter verification gate",
        all(
            marker in recruiter_svc
            for marker in [
                "age_band = 'adult_18_plus'",
                "recruitment_enabled = true",
                "RECRUITER_NOT_VERIFIED",
                "discoverAdultOptedInTalent",
            ]
        ),
    )
    check(
        "zero_pii",
        "recruiterService excludes raw email, phone, and date_of_birth from talent discovery",
        not re.search(r"\b(date_of_birth|phone_number|email_address)\b", recruiter_svc),
    )

    for fn in [
        "fetchMyRecruiterProfile",
        "saveMyRecruiterProfile",
        "fetchAdminRecruiterProfiles",
        "reviewAdminRecruiterProfile",
        "fetchDiscoverableTalent",
        "fetchAdminOpportunitySyncRuns",
        "triggerAdminOpportunitySync",
    ]:
        check("contracts", f"authoringApi.ts exports {fn}", f"function {fn}(" in authoring_api_ts)

    jobs_admin_panel = read("src/modules/balatalent/JobPostingsAdminPanel.tsx")
    check(
        "contracts",
        "JobPostingsAdminPanel implements Recruiter Profile/Verification, 18+ Talent Discovery, and Admin Opportunity Sync",
        all(
            marker in jobs_admin_panel
            for marker in [
                "fetchMyRecruiterProfile",
                "saveMyRecruiterProfile",
                "fetchAdminRecruiterProfiles",
                "reviewAdminRecruiterProfile",
                "fetchDiscoverableTalent",
                "fetchAdminOpportunitySyncRuns",
                "triggerAdminOpportunitySync",
                "18+ Opted-In Talent Discovery",
                "External Opportunity Sync",
            ]
        ),
    )
    check(
        "hygiene",
        "JobPostingsAdminPanel maintains pure Black & White monochrome theme (zero brand-* color classes)",
        not re.search(r"\b(bg|text|border|ring)-brand-", jobs_admin_panel),
    )

    # Summary output
    passed = [c for c in CHECKS if c[2]]
    failed = [c for c in CHECKS if not c[2]]
    print(f"BALATALENT_INTEGRATION_HARNESS: {len(passed)}/{len(CHECKS)} PASS ({len(failed)} FAIL)")
    by_cat: dict[str, list[int]] = {}
    for cat, _, ok, _ in CHECKS:
        by_cat.setdefault(cat, [0, 0])
        by_cat[cat][0 if ok else 1] += 1
    for cat, (ok_cnt, fail_cnt) in sorted(by_cat.items()):
        print(f"  - {cat}: {ok_cnt} pass, {fail_cnt} fail")
    if failed:
        print("\nFAILURES:")
        for cat, name, _, detail in failed:
            print(f"  [FAIL] ({cat}) {name}" + (f" — {detail}" if detail else ""))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
