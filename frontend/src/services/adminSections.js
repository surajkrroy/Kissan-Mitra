export const sections = [
  ['overview','Overview','Dashboard'],
  ['complaints','Complaints','Notifications'],
  ['support','User Support','Profile'],
  ['verification','Verification','Leaf'],
  ['payments','Payment & Refund Reports','Mandi Prices'],
  ['activity','Activity History','Orders'],
]
export const adminPath = key => '/admin/dashboard' + (key === 'overview' ? '' : '?section='+key)
export const currentSection = search => sections.find(([key])=>key===new URLSearchParams(search).get('section')) || sections[0]
