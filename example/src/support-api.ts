import guide from './support.json';

// Simulate GET /api/guides/:id. A real server also checks the signed-in
// recipient and expiration. No server, credentials or internet needed here.
export async function getGuide(
  id: string,
  signal: AbortSignal,
  attempt: number,
): Promise<unknown> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, 350);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new Error('Cancelled'));
      },
      { once: true },
    );
  });
  if (id === 'offline') {
    if (attempt === 0) throw new Error('Network unavailable');
    return guide;
  }
  if (id === 'flexible') {
    // Same screens and controls. Only support's step configuration differs.
    const [tour] = guide.tours;
    const [first, ...rest] = tour.steps;
    return {
      schemaVersion: guide.schemaVersion,
      tours: [
        {
          ...tour,
          id: 'support-flexible',
          steps: [
            {
              ...first,
              advanceOn: 'either',
              body: 'Tap View Tracker or use Open Tracker below.',
            },
            ...rest,
          ],
        },
      ],
    };
  }
  if (id === 'incompatible') return { ...guide, schemaVersion: 2 };
  if (id !== '8f3k29') return null;
  return guide;
}
