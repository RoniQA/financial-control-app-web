import * as Joi from 'joi';

const PLACEHOLDER_SECRETS = [
  'your-super-secret-jwt-key-change-in-production',
  'your-super-secret-refresh-key-change-in-production',
  'your-super-secure-jwt-secret-here',
];

const secret = Joi.string()
  .min(32)
  .invalid(...PLACEHOLDER_SECRETS)
  .messages({
    'string.min': '{#label} precisa ter pelo menos 32 caracteres',
    'any.invalid':
      '{#label} ainda está com o valor de exemplo: gere um segredo aleatório',
  });

const schema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3001),
  DATABASE_URL: Joi.string().uri({ scheme: ['postgres', 'postgresql'] }),
  JWT_SECRET: secret.required(),
  JWT_REFRESH_SECRET: secret
    .required()
    .invalid(Joi.ref('JWT_SECRET'))
    .messages({
      'any.invalid':
        'JWT_REFRESH_SECRET deve ser diferente de JWT_SECRET e não pode ser o valor de exemplo',
    }),
  JWT_EXPIRES_IN: Joi.string().default('1h'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
  /** Comma-separated list of allowed browser origins, e.g. "https://app.example.com,http://localhost:3000". */
  CORS_ORIGINS: Joi.string().allow('').default('http://localhost:3000'),
}).unknown(true);

/** Fails fast at boot instead of running with missing or placeholder secrets. */
export function validateEnv(config: Record<string, unknown>) {
  const { error, value } = schema.validate(config, { abortEarly: false });
  if (error) {
    throw new Error(
      `Configuração inválida:\n- ${error.details.map((d) => d.message).join('\n- ')}`
    );
  }
  return value;
}
