// A finite vocabulary keeps queries, retrieved passages and provider reasoning out of the UI.
const actions = new Map([
  ['searchPeople', 'Searching the type directory'],
  ['showTypes', 'Preparing type diagrams'],
  ['decodeType', 'Working out the type'],
  ['spectrum', 'Calculating trait spectra'],
  ['analytics', 'Analyzing the type directory'],
  ['practice', 'Preparing a practice question'],
  ['searchKnowledge', 'Searching OPS material'],
  ['searchConversation', 'Looking back through this chat'],
  ['web_search', 'Searching the web'],
  ['setSavedType', 'Checking your saved type'],
  ['clearSavedType', 'Checking your saved type'],
  ['lookupPortrait', 'Finding a portrait'],
])
export function toolActivity(name: string) {
  return actions.get(name)
}
