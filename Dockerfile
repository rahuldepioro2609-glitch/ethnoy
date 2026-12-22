FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production \
    PORT=4000

WORKDIR /app

# Dedicated, locked, non-login identities (UD-1). No home directory, no login shell, no supplementary
# groups. 10001 runs the API; 10002 runs migrations (docker-compose.yml, service "migrate").
# /var/lib/eltnoy/documents is the private institution-document root: a fresh named volume mounted
# there inherits 10001:10001 0700 from the image.
# ghostscript is installed for server-side PDF Mart auto-compression (5MB-150MB PDFs shrunk on disk).
RUN apt-get update \
 && apt-get install -y --no-install-recommends ghostscript \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd --system --gid 10001 eltnoy-api \
 && useradd --system --uid 10001 --gid 10001 --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin eltnoy-api \
 && groupadd --system --gid 10002 eltnoy-migrate \
 && useradd --system --uid 10002 --gid 10002 --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin eltnoy-migrate \
 && usermod --lock eltnoy-api && usermod --lock eltnoy-migrate \
 && install -d -o 10001 -g 10001 -m 0700 /var/lib/eltnoy/documents \
 && install -d -o 0 -g 0 -m 0755 /run/secrets

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Application files stay owned by root: neither runtime identity can modify them.
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/src/utils/examConfig.ts ./src/utils/examConfig.ts
COPY --from=build /app/src/utils/examSchedule.ts ./src/utils/examSchedule.ts
COPY --from=build /app/src/utils/institutionDocuments.ts ./src/utils/institutionDocuments.ts
COPY --from=build /app/src/utils/instituteProfile.ts ./src/utils/instituteProfile.ts
COPY --from=build /app/src/utils/instituteSettings.ts ./src/utils/instituteSettings.ts
COPY --from=build /app/src/utils/instituteWebsite.ts ./src/utils/instituteWebsite.ts
COPY --from=build /app/src/utils/otrValidation.ts ./src/utils/otrValidation.ts
COPY --from=build /app/src/utils/websiteBuilder.ts ./src/utils/websiteBuilder.ts
COPY --from=build /app/src/utils/questionImport.ts ./src/utils/questionImport.ts
COPY --from=build /app/src/utils/recordTypes.ts ./src/utils/recordTypes.ts
COPY --from=build /app/src/utils/staffPermissions.ts ./src/utils/staffPermissions.ts
COPY --from=build /app/src/utils/subscription.ts ./src/utils/subscription.ts
COPY --from=build /app/src/utils/ngoMembership.ts ./src/utils/ngoMembership.ts
COPY --from=build /app/src/utils/workspaceExams.ts ./src/utils/workspaceExams.ts
COPY --from=build /app/src/utils/workspaceQuestions.ts ./src/utils/workspaceQuestions.ts
COPY --from=build /app/src/utils/docUtility.ts ./src/utils/docUtility.ts
COPY --from=build /app/src/utils/csrFunding.ts ./src/utils/csrFunding.ts
COPY --from=build /app/src/utils/launchPortal.ts ./src/utils/launchPortal.ts
COPY --from=build /app/src/utils/ngoFundingEngine.ts ./src/utils/ngoFundingEngine.ts
COPY --from=build /app/src/utils/ngoSocialManager.ts ./src/utils/ngoSocialManager.ts
COPY --from=build /app/src/utils/ngoETest.ts ./src/utils/ngoETest.ts
COPY --from=build /app/src/modules/mcqStudio/types.ts ./src/modules/mcqStudio/types.ts

USER 10001:10001
EXPOSE 4000

# Node is PID 1 (no npm): SIGTERM reaches the API's graceful shutdown and npm writes no log files.
CMD ["node", "--import", "tsx", "server/index.ts"]
