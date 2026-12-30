import React from 'react';
import oquvchilarUsersData from '../../assets/oquvchilar-users.json';
import TgsIcon from './TgsIcon';

export default function OquvchilarUsersIcon(props) {
  return <TgsIcon animationData={oquvchilarUsersData} segment={[0, 30]} {...props} />;
}
