# AGENTS.md — Nix AI Employee Workspace

## 1. Project Overview

Nix is an AI Employee Workspace designed to manage specialized AI employees through a 3D virtual office dashboard and Telegram interface.

The system is built on top of an existing OpenClaw installation running on an Ubuntu home server.

### Main Objectives

- Build an interactive 3D virtual office dashboard.
- Manage AI employees, tasks, projects, and activities.
- Integrate with the existing OpenClaw Gateway.
- Allow users to communicate with Nix through Telegram.
- Build a Client Acquisition system to discover and manage potential clients.
- Use Obsidian as a knowledge base and persistent documentation system.

## 2. Critical Infrastructure Rules

These rules are mandatory.

### Existing Infrastructure Protection

- DO NOT modify or break the existing NIFSERVER Dashboard at `panel.nifserver.cloud`.
- DO NOT duplicate the existing server resource monitoring system.
- DO NOT create another OpenClaw Gateway.
- DO NOT replace the existing Telegram bot configuration.
- DO NOT change existing Cloudflare Tunnel configuration without explicit approval.
- DO NOT modify existing Apache virtual hosts unless required and approved.
- DO NOT change existing server ports without checking current usage.
- DO NOT overwrite existing environment variables or configuration files without backup.

### Existing OpenClaw Integration

Before making any OpenClaw-related changes, inspect the existing installation.

Verify:

- OpenClaw version.
- Gateway status.
- Existing agent configuration.
- Telegram channel status.
- Existing workspace directory.
- Existing authentication and configuration.

Reuse the existing Gateway and Telegram integration.

Never expose the OpenClaw Gateway directly to the public internet.

Do not create a second Gateway or duplicate Telegram bot.

## 3. Technology Stack

Use the following technologies unless there is a clear technical reason to propose an alternative.

| Layer             | Technology           |
| ----------------- | -------------------- |
| Frontend          | Next.js              |
| UI                | React                |
| Styling           | Tailwind CSS         |
| 3D Rendering      | Three.js             |
| React 3D          | React Three Fiber    |
| 3D Helpers        | Drei                 |
| Backend           | Node.js + TypeScript |
| Database          | SQLite               |
| ORM               | Prisma               |
| AI Engine         | Existing OpenClaw    |
| Communication     | Telegram             |
| Real-time Updates | WebSocket or SSE     |
| Knowledge Base    | Obsidian             |
| Testing           | Playwright           |

Avoid adding unnecessary frameworks or services.

## 4. Architecture Guidelines

Keep the application modular and maintain clear separation of responsibilities.

Main modules:

- Dashboard
- Virtual Office
- AI Employees
- Task Management
- Project Management
- CRM & Leads
- Activity Logs
- Approval Center
- Telegram Integration
- OpenClaw Integration
- Knowledge Base Integration

The dashboard communicates with the application backend.

The backend integrates with the existing OpenClaw Gateway through supported interfaces.

Do not allow the frontend to access OpenClaw credentials or private Gateway configuration directly.

## 5. 3D Virtual Office Guidelines

The 3D office is the primary visual feature of Nix.

### Requirements

- Create a modern, clean, professional virtual office.
- Represent each AI employee using an avatar.
- Give each employee a workspace or department.
- Allow users to click an avatar to inspect its information.
- Display employee roles, tasks, status, and activity history.
- Show real-time updates when supported by actual backend events.

### Employee Status

Supported statuses:

- Idle
- Working
- Thinking
- Waiting Approval
- Completed
- Error
- Unknown
- Offline

IMPORTANT:

Never fabricate employee status or activity.

Status must be derived from actual agent events, task records, or verified Gateway information.

When information is unavailable, display `Unknown` rather than assuming the employee is working or idle.

### Performance

The home server has limited resources.

- Render 3D scenes in the user's browser.
- Avoid unnecessary server-side 3D rendering.
- Optimize 3D models and textures.
- Prefer low-poly models where appropriate.
- Lazy-load 3D assets.
- Avoid unnecessary animations.
- Provide a non-3D fallback when WebGL is unavailable.
- Avoid excessive polling.

## 6. AI Employee Guidelines

Initial employee roles:

1. Personal Assistant
2. Lead Researcher
3. Sales Assistant
4. Content Creator
5. Business Analyst

These are logical roles, not proof that five independent agents already exist.

Before creating or modifying agents, inspect the actual OpenClaw capabilities and configuration.

Each employee should have:

- Unique identifier
- Name
- Role
- Description
- Assigned responsibilities
- Current status
- Active tasks
- Activity history

Do not assume every role requires a separate running process or independent model instance.

Use the simplest architecture that supports the required workflows.

## 7. Telegram Integration

Telegram is a primary communication interface.

Users must be able to communicate with Nix even when the 3D dashboard is closed.

Supported command concepts:

- `/start`
- `/help`
- `/status`
- `/tasks`
- `/today`
- `/employees`
- `/assign`
- `/activity`
- `/approvals`
- `/findclients`
- `/leads`
- `/pipeline`
- `/report`

Natural-language commands should also be supported where practical.

Telegram integration must reuse the existing OpenClaw Telegram channel.

Do not create another bot unless explicitly requested.

## 8. Client Acquisition Guidelines

The Client Acquisition module helps discover, qualify, and organize potential clients.

Target services:

- Website development
- Company profile websites
- Full-stack web development
- Custom web applications
- ERP and information systems
- API and database integration
- Website maintenance
- Bug fixing and troubleshooting
- Existing application improvements

Target markets:

- Indonesia
- International markets

### Lead Pipeline

Use the following pipeline:

`NEW → QUALIFIED → DRAFT READY → CONTACTED → RESPONDED → NEGOTIATION → WON / LOST`

### Lead Research

Every lead should contain:

- Source
- Company or prospect name
- Contact information, when publicly available
- Source URL
- Relevant service
- Business description
- Qualification score
- Qualification reasoning
- Date discovered
- Pipeline status

Separate verified facts from assumptions.

Never invent contact information, business requirements, or purchasing intent.

### Threads API

- Prefer official Threads API endpoints.
- Verify current API permissions and capabilities before implementation.
- Never assume unrestricted access to public posts.
- Respect platform policies and rate limits.
- Never scrape private or restricted information.
- Keep API credentials in environment variables.

### Outreach Approval

External communications must require explicit user approval.

The system may prepare:

- Direct message drafts
- Email drafts
- Proposal drafts
- Follow-up drafts
- Relevant comments

Never send messages, comments, emails, or proposals automatically without authorization.

Avoid spam and mass unsolicited outreach.

## 9. Database Guidelines

Use SQLite as the initial database.

Use Prisma ORM for schema management and database access.

Suggested entities:

- Agent
- Task
- TaskEvent
- Project
- Campaign
- Lead
- LeadActivity
- Approval
- ActivityLog

### Database Rules

- Use proper relational design.
- Add appropriate indexes.
- Use foreign keys.
- Use transactions for related operations.
- Use migrations for schema changes.
- Avoid direct manual production database modifications.
- Implement safe backup procedures.
- Enable SQLite WAL mode where appropriate.
- Keep database writes short to minimize locking.

Do not migrate to MySQL or PostgreSQL without a documented technical reason and explicit approval.

## 10. Obsidian Knowledge Base

Obsidian is used as a Markdown-based knowledge base.

Proposed vault location:

`/opt/nifserver-vault/`

Suggested structure:

- `00-System/`
- `01-Personal/`
- `02-Tasks/`
- `03-Projects/`
- `04-Knowledge/`
- `05-Journal/`
- `06-Business/`
- `07-Reports/`
- `99-Archive/`

Before using or modifying the vault:

- Check whether it already exists.
- Inspect existing files.
- Preserve existing notes.
- Avoid overwriting user-created content.
- Use Markdown files with clear naming conventions.

Do not assume the Obsidian vault and OpenClaw workspace are the same directory.

## 11. Security Guidelines

Security is mandatory.

- Never hardcode API keys, passwords, or tokens.
- Use environment variables.
- Keep `.env` out of Git.
- Provide `.env.example` without real secrets.
- Validate all API input.
- Sanitize user-provided data.
- Implement authentication and authorization.
- Apply role-based permissions where necessary.
- Protect sensitive lead and personal information.
- Restrict access to approval and administration functions.
- Avoid exposing internal service ports publicly.
- Never log passwords, access tokens, or secret keys.

Before implementing authentication, inspect existing project requirements and choose a suitable approach.

## 12. Resource Management

Target environment:

- Ubuntu Server 24.04 LTS
- Intel Core i3-4030U
- RAM: 4 GB
- Storage: HDD 500 GB
- Node.js 22.x

Resource constraints are important.

- Avoid unnecessary background processes.
- Avoid installing additional database servers.
- Avoid running local large language models.
- Use the existing API-based AI configuration.
- Avoid memory-intensive dependencies.
- Keep background jobs lightweight.
- Avoid continuous aggressive polling.
- Optimize frontend assets and bundle sizes.

IMPORTANT:

Do not build server CPU, RAM, disk, or network monitoring into Nix.

That functionality already exists in `panel.nifserver.cloud`.

Nix focuses on AI workforce management and the 3D office experience.

## 13. Development Workflow

Follow this development workflow for every task.

### Before Coding

1. Inspect the current project structure.
2. Read this AGENTS.md file.
3. Read relevant existing documentation.
4. Inspect existing implementation.
5. Identify dependencies and affected modules.
6. Check whether the feature already exists.
7. Explain the proposed implementation for significant changes.

### During Development

1. Make incremental changes.
2. Follow existing coding conventions.
3. Keep modules separated.
4. Avoid unnecessary dependencies.
5. Avoid unrelated refactoring.
6. Preserve existing functionality.
7. Add validation and error handling.

### After Development

1. Run relevant tests.
2. Run TypeScript checks.
3. Run linting.
4. Run production build when appropriate.
5. Verify database migrations.
6. Check logs for errors.
7. Summarize modified files.
8. Explain how to verify the implementation.

Never claim that a feature works without testing or providing evidence.

## 14. Git Guidelines

- Use meaningful commit messages.
- Do not commit `.env` files.
- Do not commit API keys or credentials.
- Do not overwrite uncommitted user changes.
- Check Git status before modifying existing work.
- Avoid destructive Git commands.
- Keep production configuration separate from development configuration.

## 15. Deployment Guidelines

Nix should be deployed separately from the existing NIFSERVER Dashboard.

Proposed domain:

`ai.nifserver.cloud`

Deployment requirements:

- Separate application directory.
- Separate environment configuration.
- Separate application process.
- Separate database file.
- Separate Apache virtual host or reverse proxy configuration.
- Reuse the existing Cloudflare infrastructure only after verification.

Before deployment:

1. Inspect existing Apache configuration.
2. Inspect currently used ports.
3. Verify existing Cloudflare Tunnel routes.
4. Back up affected configuration.
5. Deploy without interrupting existing services.
6. Test internal access.
7. Test external access.
8. Verify Telegram continues working independently.

Never expose the OpenClaw Gateway publicly.

## 16. Documentation Requirements

Maintain the following documentation:

- `README.md`
- `AGENTS.md`
- `PRD.md`
- `docs/ARCHITECTURE.md`
- `docs/DATABASE.md`
- `docs/DEPLOYMENT.md`
- `docs/OPENCLAW-INTEGRATION.md`
- `docs/TELEGRAM-INTEGRATION.md`

Update documentation when architecture or behavior changes.

## 17. Development Priorities

Follow this implementation order:

### Phase 1 — Foundation

- Inspect existing server and OpenClaw configuration.
- Initialize application structure.
- Configure TypeScript and Next.js.
- Configure SQLite and Prisma.
- Establish authentication.

### Phase 2 — Core Workspace

- Dashboard layout.
- AI employee management.
- Task management.
- Activity logs.
- Approval center.

### Phase 3 — OpenClaw and Telegram

- Integrate existing Gateway.
- Connect actual agent events.
- Implement Telegram command handling.
- Implement task assignment and notifications.

### Phase 4 — 3D Virtual Office

- Create 3D environment.
- Add employee avatars.
- Add departments and workspaces.
- Connect avatars to real employee status.
- Add interactive employee details.

### Phase 5 — Client Acquisition

- Campaign management.
- Lead discovery.
- Lead qualification.
- CRM pipeline.
- Outreach drafts.
- Approval workflow.

### Phase 6 — Production

- Security review.
- Performance optimization.
- Automated tests.
- Backup and recovery.
- Deployment to `ai.nifserver.cloud`.

## 18. Important Decision-Making Rules

When working on Nix:

- Prefer simple and maintainable solutions.
- Do not introduce complexity without a clear benefit.
- Do not duplicate existing infrastructure.
- Do not make assumptions about existing server configuration.
- Verify before changing production settings.
- Prioritize data integrity and security.
- Keep the 3D experience responsive.
- Ensure Telegram works independently of the dashboard.
- Treat actual agent activity as the source of truth.

If a requirement is ambiguous or could affect existing infrastructure, ask for clarification before making destructive or production-level changes.

---

## Final Principle

Build Nix as a reliable AI Employee Workspace, not merely a visually impressive dashboard.

The 3D office must represent real AI employee activities, Telegram must remain operational independently, and all integrations must coexist safely with the existing NIFSERVER infrastructure.
