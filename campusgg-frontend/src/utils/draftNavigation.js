// Scope the bypass to navigation immediately after saving or deleting a draft.
export function createDraftNavigationGuard() {
  let bypass = false
  return {
    shouldBlock(dirty, published, { currentLocation, nextLocation }) {
      return dirty && !published && !bypass && (
        currentLocation.pathname !== nextLocation.pathname
        || currentLocation.search !== nextLocation.search
      )
    },
    allowDraftNavigation(navigate) {
      bypass = true
      try {
        return navigate()
      } finally {
        bypass = false
      }
    },
  }
}
