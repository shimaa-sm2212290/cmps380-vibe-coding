const PHONE = "+974 5555 1234";
const EMAIL = "savoriaOrder@savoria.qa";
const INSTAGRAM_HANDLE = "@savoria.qa";
const INSTAGRAM_URL = "https://www.instagram.com/savoria.qa/";

function InstagramIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <p className="footer-copy">© 2026 Savoria. All rights reserved.</p>

        <ul className="footer-contact">
          <li>
            <a href={`tel:${PHONE.replace(/[^\d+]/g, "")}`}>{PHONE}</a>
          </li>
          <li>
            <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          </li>
          <li>
            <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
              <InstagramIcon />
              <span>{INSTAGRAM_HANDLE}</span>
              <span className="visually-hidden"> on Instagram (opens in a new tab)</span>
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
