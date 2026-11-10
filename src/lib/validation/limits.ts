// Field limits shared by the zod schemas and the form inputs; no imports, so forms can use them in the
// browser without zod.
export const NAME_MAX = 200;
export const ADDRESS_MAX = 500;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 12; // B1b
export const PASSWORD_MAX = 72; // GoTrue refuses longer passwords
export const CODE_MAX = 40; // catalog codes (docs/app.md, U3)
export const WAIT_MINUTES_MIN = 5; // host_wait_minutes BETWEEN 5 AND 120 (unit 4)
export const WAIT_MINUTES_MAX = 120;
export const RETENTION_MONTHS_MAX = 32767; // smallint: no business limit before the legal review (U7)
export const PURPOSE_MAX = 500; // the purpose of a visit (docs/app.md, Y10)
export const PARTICIPANTS_MAX = 20; // participants in one form (Y10, Z2)
export const PHONE_MAX = 40;
export const PLATE_MAX = 20;
export const NOTICE_MAX = 20000; // the privacy notice of a client (docs/app.md, J1)
