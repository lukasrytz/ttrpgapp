import type { ClientPlugin } from '@ttrpgapp/shared/plugin-client';
import RavenloftPage from './RavenloftPage';

export const ravenloftClientPlugin: ClientPlugin = {
  id: 'ravenloft',
  name: 'Castle Ravenloft',
  description:
    'Tactical Curse of Strahd castle room graph, vampire hunt AI tracker, and zone atmosphere sync.',
  defaultEnabled: true,
  nav: [{ path: '/tracker', label: 'Castle Ravenloft', icon: '🦇' }],
  routes: [{ path: '/tracker', component: RavenloftPage }],
};
