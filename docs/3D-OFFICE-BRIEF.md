# CODEX PROMPT — NIX 3D AI EMPLOYEE WORKSPACE

## Project Objective

Pembaruan arahan pemilik 9 November 2026: UI/UX, kantor, dan orang-orang diminta lebih sederhana dan interaktif, dengan gerakan visual. Default terbaru memakai kantor open-plan ringkas, avatar manusia prosedural yang distilisasi, klik orang/meja, gerak ambient dan sapaan, serta kontrol jeda/reduced-motion. Arahan baru ini menggantikan tuntutan detail model/arsitektur di brief historis berikut. [Implementasi/aset](3D-ASSETS.md). Status AI tetap bersumber dari backend.

Build a visually impressive, interactive 3D virtual office dashboard for **Nix — AI Employee Workspace**, using Three.js.

The dashboard represents a virtual office where AI employees work in different departments. Users can explore the office, interact with employee characters, inspect their activities, assign tasks, and monitor their work.

This is NOT a server resource monitoring dashboard.

The existing server monitoring functionality is already available at `panel.nifserver.cloud`.

The main focus is creating an immersive 3D workspace that feels like a real modern technology company office.

---

## 1. Visual Direction

Use a premium, modern, stylized 3D visual direction.

**Art style:**
- High-quality stylized 3D.
- Semi-realistic human characters.
- Smooth geometry and detailed character models.
- Modern architectural environment.
- Professional office atmosphere.
- Soft global illumination.
- Realistic shadows and ambient occlusion.
- PBR materials.
- Subtle reflections and lighting.
- Clean and sophisticated color palette.

The visual quality should resemble a modern 3D simulation game or a premium animated 3D environment.

### Strictly Avoid

- Pixel art.
- Voxel characters.
- Minecraft-style models.
- 2D sprites.
- Flat cartoon illustrations.
- Extremely simplistic low-poly characters.
- Primitive geometric shapes used as final character models.
- Cheap-looking default Three.js demo assets.

Characters must look like actual human 3D avatars, not cubes or abstract placeholders.

## 2. 3D Office Environment

Create a modern open-plan technology company office.

### Office Design

The environment should include:

- Modern office architecture.
- Glass partitions.
- Large windows.
- Individual employee desks.
- Office chairs.
- Desktop computers and monitors.
- Laptops.
- Bookshelves.
- Meeting rooms.
- Indoor plants.
- Lounge area.
- Reception area.
- Decorative lighting.
- Digital information displays.

### Office Layout

Organize the office into different departments:

1. Executive Office
2. Research Department
3. Sales Department
4. Creative Department
5. Analysis Department

Each department must have its own identifiable workspace.

The environment should be visually interesting without becoming overcrowded.

Use an isometric or elevated third-person camera angle by default, allowing users to understand the entire office layout.

Allow users to zoom, rotate, and pan around the environment.

## 3. AI Employee Characters

Create individual 3D human avatars representing Nix's AI employees.

### Character Design

Use:

- Semi-realistic human proportions.
- Detailed facial features.
- Distinct hairstyles.
- Professional casual clothing.
- Different clothing colors.
- Natural body proportions.
- Smooth skin and fabric materials.
- Realistic facial expressions where supported.

Characters should look professional, approachable, and visually distinct.

Avoid making every employee look identical.

### Character Roles

Create the following initial employee representations:

| Character | Role | Department |
|---|---|---|
| Nix | Personal Assistant | Executive Office |
| Researcher | Lead Researcher | Research |
| Sales | Sales Assistant | Sales |
| Creator | Content Creator | Creative |
| Analyst | Business Analyst | Analysis |

Nix should be the main assistant character and have a slightly more prominent visual identity.

Each character should have a unique name, role, avatar, and workstation.

### Character Animations

Use natural animation states:

- Idle breathing.
- Sitting at a desk.
- Typing on a keyboard.
- Looking at a monitor.
- Walking between workspaces.
- Thinking.
- Talking.
- Reading documents.
- Celebrating task completion.
- Waiting for approval.

Use animation blending to prevent abrupt transitions.

Animations should be subtle and professional, not exaggerated.

If actual animation assets are unavailable, use simple procedural animations temporarily.

Do not use placeholder cubes as final employee avatars.

## 4. Employee Activity Visualization

The office should visually communicate what employees are doing.

Each character must have a visible activity state.

Supported states:

- Idle
- Working
- Thinking
- Waiting Approval
- Completed
- Error
- Unknown
- Offline

Examples:

**Working**
- Character sits at a desk.
- Typing animation plays.
- Monitor shows relevant activity.
- Small status indicator appears above the character.

**Thinking**
- Character displays a thinking animation.
- Subtle visual indicator appears.

**Waiting Approval**
- Character remains at their workstation.
- An approval notification appears.

**Completed**
- Character briefly displays a completion animation.

**Error**
- A warning indicator appears.

IMPORTANT:

Employee states must eventually be connected to actual backend events and OpenClaw agent activity.

Do not fabricate employee activities.

For the initial visual prototype, use clearly labeled mock data. Keep the activity system modular so it can later be replaced with real backend data.

## 5. Interactive Employee Information

When a user clicks an employee character, display an information panel.

The panel should contain:

- Employee name.
- Avatar.
- Role.
- Department.
- Current status.
- Current task.
- Task description.
- Recent activity.
- Completed tasks.
- Assigned projects.
- Last activity timestamp.

Provide actions:

- Assign Task.
- View Details.
- View Activity History.
- Open Conversation.

The interface should feel like an actual AI workforce management system.

## 6. Dashboard Interface

Build a modern dashboard UI around the 3D environment.

### Header

Include:

- Nix logo/name.
- Workspace name.
- Current date and time.
- Notification icon.
- User profile.
- Connection status.

### Left Sidebar

Navigation:

- Overview
- Virtual Office
- AI Employees
- Tasks
- Projects
- CRM & Leads
- Activity Logs
- Approval Center
- Settings

### Main Workspace

The main content area should prioritize the 3D office.

Provide an optional compact information panel showing:

- Total AI employees.
- Active tasks.
- Completed tasks.
- Pending approvals.
- Active projects.

Do not include CPU, RAM, disk, or network monitoring.

### Design Language

Use a clean, premium interface.

Suggested palette:

- Dark navy: `#111827`
- Deep blue: `#1E293B`
- Primary accent: `#6366F1`
- Secondary accent: `#38BDF8`
- Background: `#F8FAFC`
- White surfaces.
- Subtle shadows and borders.

Support dark mode if practical.

The interface must be responsive, but optimize the full 3D experience primarily for desktop and laptop screens.

## 7. Technology Requirements

Use the existing repository stack where possible.

Preferred technologies:

- Next.js
- React
- TypeScript
- Tailwind CSS
- Three.js
- React Three Fiber
- Drei

Use Three.js through React Three Fiber if the project already uses React.

Recommended components:

- Canvas
- OrbitControls
- PerspectiveCamera
- Environment
- ContactShadows
- Html
- useGLTF
- useAnimations
- Suspense

Use GLTF/GLB for 3D character and environment assets.

Keep the 3D scene modular.

Suggested components:

```text
components/
├── office/
│   ├── OfficeScene.tsx
│   ├── OfficeEnvironment.tsx
│   ├── OfficeCamera.tsx
│   ├── OfficeLighting.tsx
│   ├── Department.tsx
│   ├── EmployeeAvatar.tsx
│   ├── EmployeeAnimations.tsx
│   ├── EmployeeStatus.tsx
│   └── EmployeeInfoPanel.tsx
├── dashboard/
│   ├── DashboardLayout.tsx
│   ├── Sidebar.tsx
│   ├── Header.tsx
│   └── OverviewCards.tsx
└── ui/
    ├── StatusBadge.tsx
    ├── NotificationPanel.tsx
    └── TaskPanel.tsx
```

Adjust the structure to match the existing repository conventions.

## 8. Character Asset References

Use these sources as visual and technical references when selecting character assets:

### A. Sketchfab — Stylized 3D Human Characters

Reference:
https://sketchfab.com/

Search keywords:
- Stylized Human Character
- Semi Realistic Office Worker
- Stylized Business Character
- Rigged Human Character
- Professional 3D Avatar

Prioritize downloadable GLB or glTF assets with clear commercial-use licensing.

### B. Mixamo — Character Rigging and Animation

Reference:
https://www.mixamo.com/

Use it as a reference for:
- Human character rigs.
- Idle animations.
- Walking animations.
- Typing-related animation alternatives.
- Talking and sitting animations.

Verify asset licensing and compatibility before using assets in production.

### C. Blender — Custom Character Preparation

Reference:
https://www.blender.org/

Use Blender when character models need:
- Material adjustments.
- Rigging.
- Animation preparation.
- Texture optimization.
- GLB export.

### Asset Selection Rules

- Prefer high-quality stylized semi-realistic human models.
- Prefer rigged characters.
- Prefer GLB/glTF format.
- Optimize textures and geometry.
- Check licensing before including external assets.
- Do not use copyrighted game characters or unauthorized commercial assets.
- Do not download random models without checking their licenses.

If suitable assets cannot be obtained, create a reusable avatar system with properly modeled stylized human characters.

## 9. Performance Optimization

The application runs on a home server with limited hardware:

- Intel Core i3-4030U.
- 4 GB RAM.
- Ubuntu Server 24.04.
- HDD storage.

The server should only serve application data and assets.

All Three.js rendering must happen in the user's browser.

Requirements:

- Lazy-load 3D assets.
- Optimize GLB files.
- Compress textures.
- Use efficient lighting.
- Avoid excessive real-time shadows.
- Limit unnecessary animations.
- Avoid excessive draw calls.
- Avoid unnecessary React re-renders.
- Dispose of unused Three.js resources.
- Provide a fallback when WebGL is unavailable.

Do not introduce additional background services just to render the 3D office.

## 10. Implementation Strategy

Do not immediately rewrite the entire application.

First:

1. Inspect the existing repository.
2. Read `AGENTS.md` and `PRD.md`.
3. Identify the current framework and dependencies.
4. Inspect existing routes and components.
5. Check whether Three.js or React Three Fiber is already installed.
6. Identify the best location for the virtual office module.
7. Provide a short implementation plan.

Then implement incrementally.

### Milestone 1 — 3D Office Prototype

- Create the 3D scene.
- Build the office environment.
- Add department areas.
- Add camera controls.
- Establish lighting and materials.

### Milestone 2 — Employee Avatars

- Add human 3D characters.
- Assign characters to workspaces.
- Add idle and working animations.
- Add employee name labels.
- Implement character selection.

### Milestone 3 — Employee Interaction

- Add employee information panels.
- Display employee status.
- Display tasks and activity history.
- Add task assignment UI.

### Milestone 4 — Dashboard Integration

- Integrate the 3D office into the dashboard layout.
- Add sidebar navigation.
- Add overview cards.
- Add notifications.
- Add responsive behavior.

### Milestone 5 — Real Data Integration

- Connect employee information to the backend.
- Connect status to actual OpenClaw events.
- Connect tasks to SQLite through Prisma.
- Implement live updates using WebSocket or SSE where appropriate.

Do not claim this milestone is complete until real data is connected and verified.

## 11. Quality Acceptance Criteria

The implementation is considered successful when:

1. The 3D office renders correctly in a desktop browser.
2. The office has recognizable departments and workstations.
3. Characters are actual human 3D avatars, not pixel art or primitive placeholders.
4. Each employee has a distinct visual identity.
5. Users can rotate, zoom, and navigate the office.
6. Clicking a character opens employee information.
7. Employee status indicators are visible.
8. The dashboard UI integrates cleanly with the 3D environment.
9. The application does not interfere with the existing NIFSERVER Dashboard.
10. The application does not create a second OpenClaw Gateway.
11. The browser remains responsive with optimized 3D assets.
12. The application can display a fallback if WebGL is unavailable.

## Final Instruction

Prioritize visual quality, usability, and architectural maintainability.

The result should feel like a premium 3D virtual office for a real AI-powered company.

Do not deliver a basic Three.js tutorial scene with a floor, cubes, and primitive characters.

Build a polished 3D workspace that can become the central visual interface for Nix AI employees.

Before making infrastructure changes, request approval.
