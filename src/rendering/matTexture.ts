/** Tile of the printed rubber cutting mat, shared by the 2D board and the 3D bench */
export const MAT_TILE_PX = 640;
export const MAT_TILE_UNITS = 5;

/** Speckled rubber with a fine line per grid unit and a bold one every 5 */
export function drawMatTile(ctx: CanvasRenderingContext2D): void {
  const unit = MAT_TILE_PX / MAT_TILE_UNITS;
  ctx.fillStyle = '#2f6b57';
  ctx.fillRect(0, 0, MAT_TILE_PX, MAT_TILE_PX);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.07)';
    const s = 1 + (i % 3);
    ctx.fillRect(Math.random() * MAT_TILE_PX, Math.random() * MAT_TILE_PX, s, s);
  }
  const line = (pos: number, alpha: number, w: number) => {
    ctx.fillStyle = `rgba(226,240,226,${alpha})`;
    ctx.fillRect(pos - w / 2, 0, w, MAT_TILE_PX);
    ctx.fillRect(0, pos - w / 2, MAT_TILE_PX, w);
  };
  for (let i = 1; i < MAT_TILE_UNITS; i++) line(i * unit, 0.13, 1.6);
  line(0, 0.42, 5);
  line(MAT_TILE_PX, 0.42, 5);
}
