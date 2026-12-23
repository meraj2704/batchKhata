export const ROLES = ['OWNER', 'ASSISTANT', 'TEACHER'] as const;
export type Role = (typeof ROLES)[number];
export const METHODS = ['CASH', 'BKASH', 'NAGAD', 'BANK'] as const;
export type Method = (typeof METHODS)[number];
