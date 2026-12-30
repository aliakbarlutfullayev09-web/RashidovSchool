import React, { useEffect, useMemo, useRef } from 'react';
import lottie from 'lottie-web/build/player/lottie_light';

function hexToRgbUnit(hex) {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return null;
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function tintLottieData(node, rgb) {
  if (!rgb || node == null) return node;
  if (Array.isArray(node)) {
    return node.map((item) => tintLottieData(item, rgb));
  }
  if (typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = tintLottieData(v, rgb);
    }
    if ((out.ty === 'fl' || out.ty === 'st') && out.c && Array.isArray(out.c.k)) {
      const k = out.c.k;
      if (k.length >= 3 && k.every((n) => typeof n === 'number')) {
        out.c = { ...out.c, k: [rgb[0], rgb[1], rgb[2], k.length >= 4 ? k[3] : 1] };
      }
    }
    return out;
  }
  return node;
}

export default function TgsIcon({
  animationData,
  color,
  className = 'w-6 h-6',
  loop = true,
  autoplay = true,
  playing,
}) {
  const containerRef = useRef(null);
  const animRef = useRef(null);
  const initialMountRef = useRef(true);

  const coloredData = useMemo(() => {
    if (!animationData) return null;
    if (!color) return animationData;
    const rgb = hexToRgbUnit(color);
    if (!rgb) return animationData;
    return tintLottieData(animationData, rgb);
  }, [animationData, color]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !coloredData) return;

    const anim = lottie.loadAnimation({
      container,
      renderer: 'svg',
      loop: playing !== undefined ? Boolean(playing && loop) : loop,
      autoplay: playing !== undefined ? Boolean(playing || autoplay) : autoplay,
      animationData: coloredData,
      rendererSettings: {
        preserveAspectRatio: 'xMidYMid meet',
      },
    });

    animRef.current = anim;
    initialMountRef.current = true;

    return () => {
      animRef.current = null;
      anim.destroy();
    };
  }, [coloredData]);

  useEffect(() => {
    const anim = animRef.current;
    if (!anim || playing === undefined) return;

    if (initialMountRef.current) {
      initialMountRef.current = false;
      if (!playing) {
        if (!autoplay) {
          anim.goToAndStop(0, true);
        }
        return;
      }
    }

    if (playing) {
      anim.loop = loop;
      anim.goToAndPlay(0, true);
    } else {
      anim.loop = false;
      anim.goToAndStop(0, true);
    }
  }, [playing, loop, autoplay]);

  return (
    <span
      ref={containerRef}
      aria-hidden="true"
      className={`tgs-icon inline-flex items-center justify-center shrink-0 [&>svg]:!w-full [&>svg]:!h-full ${className}`}
    />
  );
}
