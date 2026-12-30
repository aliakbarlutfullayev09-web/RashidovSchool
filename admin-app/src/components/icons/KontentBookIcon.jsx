import React from 'react';
import kontentBookData from '../../assets/kontent-book.json';
import TgsIcon from './TgsIcon';

export default function KontentBookIcon(props) {
  return <TgsIcon animationData={kontentBookData} segment={[0, 30]} {...props} />;
}
