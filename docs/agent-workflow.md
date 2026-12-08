# Agent workflow

Use this guide when setting up how agents work on a project. For Hito installation and theme choices, follow the [setup guide](ai.md#agent-assisted-setup).

## Share roles and ownership

Keep role definitions in a persistent project location the team already uses, such as its tracker or repository guide. Assign one writer for each affected artifact. Reuse the project's existing roles and split them further only when needed.

| Role | Owns |
| --- | --- |
| Product | Outcome, priorities, scope and acceptance criteria. Routes implementation to its owner. |
| Architect | System boundaries, shared contracts and the technical approach. |
| Designer | Visual and interaction specifications and design review. |
| Frontend | UI code, tokens, Storybook and checks for the changes it owns. |
| Design System Integration | Native design assets and their mappings to code. |
| QA | Independent verification against the Task's acceptance criteria. |
| Integration Manager | Handoffs, release evidence and execution of authorized releases. |

Add a Backend role when the project needs services or data changes. It owns those changes and their checks. An assignment specifies the owner, expected result, acceptance checks and any release permission. A request for a fix authorizes the work in scope. Publishing, deploying or merging follows the project's approval rules.

## Use the project's tracker

After Hito and theme setup, if the user wants project workflow setup, reuse the existing rules and configured connections. Ask only for missing choices: Notion, Jira or local tracking, and the actual project, database or board. Confirm the tools in the current host and verify access to the selected tracker before creating or updating work.

If a connection is missing, ask which host the user is using if it is unclear. Consult that host’s current official setup guidance, explain the steps for the chosen provider and let the user complete sign-in or consent. Confirm access to the selected Notion workspace and database or Jira site and project. Keep passwords, access tokens and recovery codes out of chat and project files. If the host has no suitable tool or access fails, give the user the manual tracker route and report the update as pending until it is confirmed.

In local mode, use the project's existing register or agree on where to keep one. Allocate stable IDs with an explicit project prefix, such as `APP-42` in a local APP register. Record the Task, owner and status there. For Notion or Jira, open or create the real Task in the selected tracker, read it back and use its actual ID or link.

## Run one chat per Task

1. **Find or record the Task.** Reuse an existing Task for the same outcome. Record the owner, scope and acceptance checks, then read back the ID and assignment.
2. **Open its execution chat.** Use a separate chat labelled with the Task ID when the host supports chat management. Reuse that chat for corrections to the same Task. If chat tools are unavailable, give the user the exact chat title and a short copyable handoff. Treat the chat as pending until it exists.
3. **Do the assigned work.** Give the executor the Task link or local record, relevant source and success criteria. Run the checks needed for the affected scope. Route disagreements about scope or ownership to the person who can decide them.
4. **Record the result on the same Task.** Link changed artifacts, state what passed, identify remaining issues and name the next owner when needed. Read back the result. Mark the Task Done only after it meets its acceptance criteria and any required, authorized release has actually completed. Otherwise, record the current owner, status and pending next step. If tracker writes are unavailable, provide the exact update for the user to paste and report it as pending.

For example, a local Task named `APP-42 — Fix dialog focus` might assign implementation to Frontend, require a keyboard check and link the changed component. Its execution chat uses that ID. A follow-up fix and its verification stay in the same chat and Task.

Installing the npm package installs the library. For a consumer project, put the workflow in its own shared instructions if the team chooses to adopt it. This repository's `AGENTS.md` is an entry point for working in this checkout.
