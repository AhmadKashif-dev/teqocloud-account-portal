/** Explains the asterisk once per form. */
export function RequiredNote() {
  return (
    <p className="text-sm text-muted-foreground">
      Fields marked <span className="text-destructive">*</span> are required.
    </p>
  );
}
