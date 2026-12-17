import { z } from 'zod';

const parseModes = ['raw_exact', 'trim', 'strip_prefix_suffix', 'regex', 'delimiter'] as const;

export const inspectBarcodeSchema = z.object({
  body: z.object({
    rawValue: z.string().min(1, 'Raw barcode value is required').max(512),
    format: z.string().trim().max(64).optional().default('unknown'),
    deviceInfo: z.string().trim().max(200).optional().default(''),
    notes: z.string().trim().max(500).optional().default(''),
    saveSample: z.boolean().optional().default(true),
  }),
});

export const updateBarcodeConfigSchema = z.object({
  body: z
    .object({
      mode: z.enum(parseModes),
      prefix: z.string().max(64).optional().default(''),
      suffix: z.string().max(64).optional().default(''),
      regexPattern: z.string().max(256).optional().default(''),
      regexCaptureGroup: z.coerce.number().int().min(0).max(10).optional().default(1),
      delimiter: z.string().max(16).optional().default('|'),
      delimiterIndex: z.coerce.number().int().min(0).max(20).optional().default(0),
      uppercase: z.boolean().optional().default(false),
      lowercase: z.boolean().optional().default(false),
      verifiedWithActualCards: z.boolean().optional().default(false),
      notes: z.string().max(500).optional().default(''),
    })
    .superRefine((data, ctx) => {
      if (data.uppercase && data.lowercase) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Cannot enable both uppercase and lowercase normalization',
          path: ['uppercase'],
        });
      }
      if (data.mode === 'regex') {
        if (!data.regexPattern) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'regexPattern is required when mode is regex',
            path: ['regexPattern'],
          });
        } else {
          try {
            new RegExp(data.regexPattern);
          } catch {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Invalid regular expression pattern',
              path: ['regexPattern'],
            });
          }
        }
      }
    }),
});

export const testBarcodeRuleSchema = z.object({
  body: z.object({
    rule: z.object({
      mode: z.enum(parseModes),
      prefix: z.string().max(64).optional(),
      suffix: z.string().max(64).optional(),
      regexPattern: z.string().max(256).optional(),
      regexCaptureGroup: z.coerce.number().int().min(0).max(10).optional(),
      delimiter: z.string().max(16).optional(),
      delimiterIndex: z.coerce.number().int().min(0).max(20).optional(),
      uppercase: z.boolean().optional(),
      lowercase: z.boolean().optional(),
    }),
    samples: z.array(z.string().min(1).max(512)).min(1).max(50),
  }),
});
