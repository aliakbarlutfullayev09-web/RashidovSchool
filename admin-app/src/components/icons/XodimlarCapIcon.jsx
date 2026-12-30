import React from 'react';
import xodimlarCapData from '../../assets/xodimlar-cap.json';
import TgsIcon from './TgsIcon';

export default function XodimlarCapIcon(props) {
  return <TgsIcon animationData={xodimlarCapData} segment={[0, 30]} {...props} />;
}
