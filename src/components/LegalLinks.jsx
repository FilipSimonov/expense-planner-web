// New tab, so a half-filled sign-up form is not lost.
export default function LegalLinks() {
  return (
    <p className="legal-links">
      <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>
      {' · '}
      <a href="/terms" target="_blank" rel="noreferrer">Terms of Service</a>
    </p>
  );
}
