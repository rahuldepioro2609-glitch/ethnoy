# ELTNOY School Mobile App (Android & iOS)

Dedicated Classplus-style React Native (Expo + TypeScript) mobile application for the ELTNOY School section with 4 built-in login roles:

- **Student** — Live & Recorded Classes, Study PDFs, Published Tests, Homework, Attendance, Fees, Report Cards
- **Parent** — Linked Child Attendance, Fee Invoices & Paid Receipts, School Notices, Report Cards
- **Teacher** — 1-Tap Daily Attendance Marking, Post Homework, Schedule Live Classes, Publish Exam Marks & Notices
- **School Admin** — School KPI Dashboard, Create Student / Parent (linked to Student) / Teacher Accounts, Fee Collection & Receipts, Notices

## Quick Start

1. Run the ELTNOY PostgreSQL migration and start the backend API from the repository root:
   ```bash
   npm run db:migrate
   npm run dev:api:local
   ```

2. Install mobile dependencies and launch Expo:
   ```bash
   cd school-mobile-app
   npm install
   npx expo start
   ```

3. On the Login screen, tap the **Settings (gear)** icon in the top-right to point the app to your ELTNOY Institution API base URL (production or local dev), enter your **School Code**, choose your role, and sign in.
   - A School Owner (`users.role = 'center'`) can sign directly into **School Admin** on mobile using their existing ELTNOY Login ID & password, and then create **Student**, **Parent** (linked to a Student), and **Teacher** accounts from the **Accounts** tab.
