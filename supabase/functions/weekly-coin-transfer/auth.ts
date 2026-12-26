export type WeeklyCoinTransferAuthEnv = {
  cronSecret?: string;
  serviceKey?: string;
};

export function isWeeklyCoinTransferAuthorized(
  req: Request,
  env: WeeklyCoinTransferAuthEnv,
): boolean {
  const headerSecret = req.headers.get('x-cron-secret');
  const auth = req.headers.get('Authorization') || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const cronSecret = env.cronSecret || '';
  const serviceKey = env.serviceKey || '';

  return (
    (cronSecret !== '' && (headerSecret === cronSecret || bearer === cronSecret)) ||
    (serviceKey !== '' && bearer === serviceKey)
  );
}
