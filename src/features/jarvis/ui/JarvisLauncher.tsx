import { useEffect } from 'react';
import { motion } from 'motion/react';
import { useJarvis } from '../engine/JarvisProvider';
import JarvisOrb, { useOrbState } from './JarvisOrb';

/** The always-present floating orb that opens Jarvis. Also binds Cmd/Ctrl+J. */
export default function JarvisLauncher() {
  const { open, toggle } = useJarvis();
  const orbState = useOrbState();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);

  return (
    <motion.button
      onClick={toggle}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.92 }}
      aria-label={open ? 'Close JARVIS' : 'Open JARVIS (Ctrl+J)'}
      data-tour="jarvis"
      // Phones reach Jarvis from the middle of the bottom bar (PhoneNav), so the
      // floating orb no longer sits over page content there.
      className="fixed bottom-6 right-6 z-[90] hidden rounded-full shadow-2xl cursor-pointer md:block"
    >
      <JarvisOrb state={orbState} size={56} />
    </motion.button>
  );
}
