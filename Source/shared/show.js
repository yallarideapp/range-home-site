// The moving row of pictures at the top of the home page: where each picture stands.
// 0 is the middle, 1 and -1 stand beside it, 2 and -2 wait out of sight.
// dir is 1 when the row moves on and -1 when it moves back: with an even number of
// pictures the one exactly opposite the middle waits on the side it has just left.
export function showPos(i, at, n, dir = 1) {
  let d = (((i - at) % n) + n) % n;
  if (d > n / 2 || (d === n / 2 && n > 2 && dir > 0)) d -= n;
  return Math.max(-2, Math.min(2, d));
}
