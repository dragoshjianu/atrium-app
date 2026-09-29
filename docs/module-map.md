# Module map

Status: draft
Last updated: 2026-09-28

## Purpose

Synthesis of the seven module sheets (docs/modules/) and docs/access-model.md: what is core, what is a module, and which module depends on which. Apart from the item marked as approved under Decided, it adds no rules of its own. Where this map and a sheet disagree, the sheet is authoritative. Written last in Sprint 1 so that the schema session starts from one view of the dependencies.

## Decided

Everything in this section is decided, either in the source named next to it or by an owner approval carried in the item itself. This document only collects it.

Core and modules (docs/access-model.md)

- The platform core is always on and belongs to no module: `clients`, `sites` (with a required time zone), users, site membership, module activation per client and the audit log. Every module depends on the core.
- There are seven modules: Visitors, Permanent Contractors, Workforce, HSE, Security Management, Compliance and Emergency Response.
- Visitors is mandatory: always active for every client, cannot be deactivated. The other six are optional and are activated per client, by `platform_admins` only.
- Visitors is a mandatory module, not part of the core (approved by the owner on 2026-09-23, session 9). The core stays as listed above; Visitors keeps its own tables and its own sheet. The core holds only what every module's authorization needs.

Dependencies per module (Dependencies section of each sheet)

| Module | Kind | Requires | Optional links |
|---|---|---|---|
| Visitors | Mandatory | Core only | Compliance, HSE and Security Management attach to it through check-in gates |
| Permanent Contractors | Optional | Core only | HSE (soft, both directions); read by Emergency Response |
| Workforce | Optional | Core only | Read by Emergency Response |
| HSE | Optional | Visitors, for the visitor part only | Contractor part: soft link with Permanent Contractors, both directions |
| Security Management | Optional | Visitors | Gate at check-in |
| Compliance | Optional | Visitors | Gate at check-in |
| Emergency Response | Optional | Core only | Reads a snapshot from Visitors, Permanent Contractors and Workforce |

Relationships between modules

| From | To | Kind | Meaning |
|---|---|---|---|
| Compliance | Visitors | Requires | The visitor must exist first (docs/modules/compliance.md) |
| Security Management | Visitors | Requires | A blacklist entry points to an existing visitor (docs/modules/security-management.md) |
| HSE, visitor part | Visitors | Requires | The visitor must exist first (docs/modules/hse.md) |
| Visitors | Compliance | Gate, soft | NDA step at check-in; without Compliance no NDA gate is enforced |
| Visitors | Security Management | Gate, soft | Blacklist check at check-in; without the module no blacklist check happens |
| Visitors | HSE | Gate, soft | Induction and certification validity check at check-in, delivered and validated on site by HSE staff in advance; without HSE no gate is enforced |
| HSE, contractor part | Permanent Contractors | Soft, both directions | Its subject is the contractor register; neither module requires the other |
| Emergency Response | Visitors | Read | Snapshot for the muster; Visitors is always active |
| Emergency Response | Permanent Contractors | Read | Snapshot when active; how contractors appear in a muster is resolved in Emergency Response |
| Emergency Response | Workforce | Read | Snapshot when active |
| Workforce | HSE, Compliance | None | No relationship for now (docs/modules/workforce.md) |

Reading the tables

- No required dependency points to an optional module. Every required edge points to Visitors, which requires only the core.
- The gates and the reads are optional: a module that is not active is simply not consulted. Emergency Response, Permanent Contractors and Workforce run without any other module.

## Proposed (unconfirmed)

- Any combination of the six optional modules is a valid activation, so activating or deactivating one needs no dependency check. This follows from the observation under Decided and holds only while Visitors stays mandatory: if IDEA-011 is promoted, activation needs rules (for example blocking the deactivation of Visitors while a dependent module is active). To be confirmed at the schema session, together with open question 7 of docs/access-model.md.

## Open questions

1. What happens to a module's data on deactivation, and what reactivation restores. Tracked as open question 7 in docs/access-model.md; not answered here.
2. The order in which the check-in gates (NDA, induction, blacklist) run, and whether a failed gate stops the others, is not stated in any sheet. A search of Visitors, Compliance, HSE and Security Management for wording about gates, order and sequence found none; Compliance only says its step follows the touchpoints already decided for the GDPR notice, and the Main flows sections of Visitors and Security Management are not written yet. Raised 2026-09-23. -- Closed 2026-09-28: the order is decided in docs/modules/visitors.md, Decided (Check-in order); this map does not restate it, per its own Purpose.

## Links

- docs/access-model.md
- docs/modules/visitors.md
- docs/modules/permanent-contractors.md
- docs/modules/workforce.md
- docs/modules/hse.md
- docs/modules/security-management.md
- docs/modules/compliance.md
- docs/modules/emergency-response.md
- docs/README.md
- BACKLOG.md: IDEA-011 (deactivatable Visitors) and IDEA-012 (self-service module activation)
