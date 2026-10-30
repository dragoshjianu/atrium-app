// Field limits shared by the zod schemas and the form inputs; no imports, so forms can use them in the
// browser without zod.
export const NAME_MAX = 200;
export const ADDRESS_MAX = 500;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 12; // B1b
export const PASSWORD_MAX = 72; // GoTrue refuses longer passwords
