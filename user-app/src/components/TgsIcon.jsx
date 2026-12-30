import React, { useEffect, useRef } from 'react';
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

function cloneAndTintLottie(node, rgb) {
  if (node == null) return node;
  if (Array.isArray(node)) {
    return node.map((item) => cloneAndTintLottie(item, rgb));
  }
  if (typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = cloneAndTintLottie(v, rgb);
    }
    if (rgb && (out.ty === 'fl' || out.ty === 'st') && out.c && Array.isArray(out.c.k)) {
      const k = out.c.k;
      if (k.length >= 3 && k.every((n) => typeof n === 'number')) {
        out.c = { ...out.c, k: [rgb[0], rgb[1], rgb[2], k.length >= 4 ? k[3] : 1] };
      }
    }
    return out;
  }
  return node;
}

function applySvgColor(container, color) {
  if (!container || !color) return;
  const svg = container.querySelector('svg');
  if (!svg) return;
  svg.querySelectorAll('[stroke]').forEach((el) => {
    const val = el.getAttribute('stroke');
    if (val && val !== 'none') el.setAttribute('stroke', color);
  });
  svg.querySelectorAll('[fill]').forEach((el) => {
    const val = el.getAttribute('fill');
    if (val && val !== 'none') el.setAttribute('fill', color);
  });
}

export default function TgsIcon({
  animationData,
  color,
  className = 'w-6 h-6',
  loop = true,
  autoplay = true,
  playing,
  playTrigger = 0,
  segments,
  restFrame = 0,
  preserveAspectRatio = 'xMidYMid meet',
}) {
  const containerRef = useRef(null);
  const animRef = useRef(null);
  const colorRef = useRef(color);
  const initialMountRef = useRef(true);
  const segmentsRef = useRef(segments);
  colorRef.current = color;
  segmentsRef.current = segments;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !animationData) return;

    const rgb = colorRef.current ? hexToRgbUnit(colorRef.current) : null;
    const freshData = cloneAndTintLottie(animationData, rgb);

    const anim = lottie.loadAnimation({
      container,
      renderer: 'svg',
      loop: playing !== undefined ? Boolean(playing && loop) : loop,
      autoplay: playing !== undefined ? Boolean(playing || autoplay) : autoplay,
      animationData: freshData,
      rendererSettings: {
        preserveAspectRatio,
      },
    });

    animRef.current = anim;
    initialMountRef.current = true;
    applySvgColor(container, colorRef.current);

    const onDomLoaded = () => {
      if (!autoplay && !playing && restFrame > 0) {
        anim.goToAndStop(restFrame, true);
      }
      applySvgColor(container, colorRef.current);
    };
    anim.addEventListener('DOMLoaded', onDomLoaded);

    return () => {
      anim.removeEventListener('DOMLoaded', onDomLoaded);
      animRef.current = null;
      anim.destroy();
    };
  }, [animationData, preserveAspectRatio, restFrame]);

  useEffect(() => {
    applySvgColor(containerRef.current, color);
  }, [color]);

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

  useEffect(() => {
    const anim = animRef.current;
    if (!anim || !playTrigger) return;

    const run = () => {
      anim.loop = false;
      anim.setSpeed(1);
      const seg = segmentsRef.current;
      if (Array.isArray(seg) && seg.length === 2) {
        anim.playSegments(seg, true);
      } else {
        anim.goToAndPlay(0, true);
      }
      applySvgColor(containerRef.current, colorRef.current);
    };

    if (anim.isLoaded) {
      run();
    } else {
      anim.addEventListener('DOMLoaded', run);
      return () => anim.removeEventListener('DOMLoaded', run);
    }
  }, [playTrigger]);

  return (
    <span
      ref={containerRef}
      aria-hidden="true"
      className={`tgs-icon inline-flex items-center justify-center shrink-0 overflow-visible [&>svg]:!w-full [&>svg]:!h-full [&>svg]:!overflow-visible ${className}`}
    />
  );
}
