/**
 * Lets each drawn prompt be graded once.
 *
 * Grading is async and the next card is drawn only after it finishes, so a
 * double tap, or a swipe finishing while a button is tapped, would otherwise
 * grade the same card twice. The check is synchronous, so a second call in
 * the same frame is refused too.
 */
export class GradeGuard {
  private gradedDrawId: number | null = null;

  /** True if this draw may be graded now; later calls for it return false. */
  begin(drawId: number): boolean {
    if (this.gradedDrawId === drawId) return false;
    this.gradedDrawId = drawId;
    return true;
  }

  /** Grading failed (nothing was saved): allow another try for this draw. */
  release(drawId: number): void {
    if (this.gradedDrawId === drawId) this.gradedDrawId = null;
  }
}
