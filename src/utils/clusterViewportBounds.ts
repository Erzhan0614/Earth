export interface ClusterViewportBounds {
  top: number;
  left: number;
  width: number;
  height: number;
}

const MARGIN = 24;
const GAP = 16;

/**
 * Region below the artist panel and above the bottom-left filter controls,
 * full width (minus margins), for the clustered stills panel.
 */
export function measureClusterViewportBounds(leftControlsEl: HTMLElement | null): ClusterViewportBounds {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const artist = document.getElementById('artist-panel-portfolio');
  const ar = artist?.getBoundingClientRect();
  const cr = leftControlsEl?.getBoundingClientRect();

  const artistBottom = ar ? ar.bottom : MARGIN + 56;
  const controlsTop = cr ? cr.top : vh - MARGIN - 140;

  let top = artistBottom + GAP;
  const bottom = controlsTop - GAP;
  let height = bottom - top;

  if (height < 120 || bottom <= top) {
    top = Math.min(artistBottom + GAP, vh * 0.18);
    height = Math.max(220, vh * 0.52);
  }

  height = Math.min(height, vh - top - MARGIN);
  height = Math.max(120, height);

  return {
    left: MARGIN,
    top: Math.max(MARGIN, top),
    width: Math.max(200, vw - MARGIN * 2),
    height,
  };
}
