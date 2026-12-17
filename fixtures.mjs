/** Fictional training fixture, not a live reservation system. Times are minutes after midnight. */
export const problem = {
  day: {start: 540, end: 720},
  step: 15,
  resources: [
    {id: 'bench-a', label: 'Adjustable electronics bench', accessible: true},
    {id: 'bench-b', label: 'Fixed electronics bench', accessible: false},
    {id: 'optics', label: 'Optics station', accessible: true},
  ],
  requests: [
    {id: 'sensor', label: 'Sensor calibration', duration: 45, earliest: 540, latest: 585, requiresAccessible: true, resourceIds: ['bench-a', 'bench-b']},
    {id: 'continuity', label: 'Continuity check', duration: 45, earliest: 540, latest: 585, requiresAccessible: false, resourceIds: ['bench-a', 'bench-b']},
    {id: 'firmware', label: 'Firmware verification', duration: 45, earliest: 555, latest: 645, requiresAccessible: false, resourceIds: ['bench-a', 'bench-b']},
    {id: 'power', label: 'Power-board inspection', duration: 30, earliest: 600, latest: 660, requiresAccessible: true, resourceIds: ['bench-a']},
    {id: 'lens', label: 'Lens alignment', duration: 60, earliest: 555, latest: 675, requiresAccessible: false, resourceIds: ['optics']},
  ],
  closures: {
    baseline: [],
    disruption: [{resourceId: 'bench-b', start: 540, end: 720}],
  },
};
export default problem;
