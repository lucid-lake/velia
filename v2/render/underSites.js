// Only load the local underwater meshes on the full tier. The wreck can
// warm up on approach once play starts. The shelf waits for a dive.
export function createUnderSites(options) {
  let shelf, wreck;
  let loadingShelf = false, loadingWreck = false;
  return (pass, count, eye, submerged, played) => {
    const [x, y, z] = eye;
    if ((x - 859.4) ** 2 + (z - 86.6) ** 2 < 62 ** 2) {
      if (!loadingWreck && played) {
        loadingWreck = true;
        import('./bargeWreck.js').then(({ createWreck }) => createWreck(options))
          .then(draw => { wreck = draw; })
          .catch(e => options.errors.push('Barge II: ' + e.message));
      }
      if (submerged) wreck?.(pass, count, options.graph.msaa);
    }
    if (submerged && (x - 59) ** 2 + z ** 2 + (y + 4) ** 2 < 34 ** 2) {
      if (!loadingShelf) {
        loadingShelf = true;
        import('./fannetteShelf.js').then(({ createShelf }) => {
          shelf = createShelf(options);
        }).catch(e => options.errors.push('Fannette shelf: ' + e.message));
      }
      shelf?.(pass, count, options.graph.msaa);
    }
  };
}
