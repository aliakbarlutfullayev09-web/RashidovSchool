import React, { useEffect, useRef, useState } from 'react';
import lottie from 'lottie-web/build/player/lottie_light';

const DEFAULT_SEGMENT = [0, 30];

/**
 * Reusable click-triggered Telegram animated emoji (.tgs → Lottie JSON) icon.
 * Stays crisp and static on frame 0 until clicked (via parent `playKey` or direct click).
 */
export default function TgsIcon({
  animationData,
  segment = DEFAULT_SEGMENT,
  className = 'w-5 h-5',
  playKey = 0,
  interactive = true,
  monochrome = false,
  ...rest
}) {
  const containerRef = useRef(null);
  const animRef = useRef(null);
  const segmentRef = useRef(segment);
  segmentRef.current = segment;
  const [selfPlayKey, setSelfPlayKey] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !animationData) return;

    const anim = lottie.loadAnimation({
      container: el,
      renderer: 'svg',
      loop: false,
      autoplay: false,
      animationData: JSON.parse(JSON.stringify(animationData)),
      rendererSettings: {
        preserveAspectRatio: 'xMidYMid meet',
      },
    });
    anim.goToAndStop(0, true);
    animRef.current = anim;

    return () => {
      animRef.current = null;
      anim.destroy();
    };
  }, [animationData]);

  const totalTrigger = playKey + selfPlayKey;

  useEffect(() => {
    if (totalTrigger <= 0) return;
    const anim = animRef.current;
    if (anim) {
      anim.playSegments(segmentRef.current, true);
    }
  }, [totalTrigger]);

  const handleClick = () => {
    if (interactive) {
      setSelfPlayKey((k) => k + 1);
    }
  };

  return (
    <span
      ref={containerRef}
      onClick={handleClick}
      aria-hidden="true"
      className={`inline-flex items-center justify-center shrink-0 leading-none [&_svg]:w-full [&_svg]:h-full [&_svg]:block ${
        monochrome ? 'tgs-monochrome' : ''
      } ${className}`}
      {...rest}
    />
  );
}
