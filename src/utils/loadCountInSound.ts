
export const loadCountInSound = async (
  audioContext: AudioContext,
    buffersRef: React.MutableRefObject<(AudioBuffer | null)[]>

) => {
  const soundUrls = [
    '/sound/three.mp3',
    '/sound/two.mp3',
    '/sound/one.mp3',
    '/sound/start.mp3',
  ];

  const promises = soundUrls.map(async (url, i) => {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        console.warn(`Failed to load count-in sound ${url}: ${response.status}`);
        buffersRef.current[i] = null;
        return;
      }
      const arrayBuffer = await response.arrayBuffer();
      const buffer = await audioContext.decodeAudioData(arrayBuffer);
      buffersRef.current[i] = buffer;
    } catch (err) {
      console.warn(`Failed to decode count-in sound ${url}:`, err);
      buffersRef.current[i] = null;
    }
  });

  await Promise.all(promises);
};
