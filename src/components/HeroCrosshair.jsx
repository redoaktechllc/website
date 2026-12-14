// Mounts the React Bits Crosshair inside the nearest <section> (the hero), so it stays
// in the hero instead of covering the page. The section must be position: relative.
// useLayoutEffect sets the container before Crosshair's own useEffect reads it.
import { useLayoutEffect, useRef } from 'react';
import Crosshair from './reactbits/Crosshair.jsx';

export default function HeroCrosshair(props) {
  const anchor = useRef(null);
  const host = useRef(null);
  useLayoutEffect(() => {
    host.current = anchor.current?.closest('section') ?? null;
  }, []);
  return (
    <>
      <span ref={anchor} hidden />
      <Crosshair containerRef={host} style={{ zIndex: 20 }} {...props} />
    </>
  );
}
