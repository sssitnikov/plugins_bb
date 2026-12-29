import type { ComponentType } from "react";

/**
 * Glyphs missing from bb's built-in icon set, drawn in the same 24×24
 * stroke style. Registered with `app.experimental_icons.register()` so the
 * names work in `experimental_Icon` and every icon field.
 */
export const customIcons: Record<string, ComponentType<{ className?: string }>> =
  Object.fromEntries(
    Object.entries({
      Briefcase: (
        <>
          <rect x="2" y="7" width="20" height="14" rx="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </>
      ),
      Rocket: (
        <>
          <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
          <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
          <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
          <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
        </>
      ),
      Heart: (
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      ),
      Flag: (
        <>
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
          <line x1="4" x2="4" y1="22" y2="15" />
        </>
      ),
      Book: (
        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
      ),
      Server: (
        <>
          <rect x="2" y="2" width="20" height="8" rx="2" />
          <rect x="2" y="14" width="20" height="8" rx="2" />
          <line x1="6" x2="6.01" y1="6" y2="6" />
          <line x1="6" x2="6.01" y1="18" y2="18" />
        </>
      ),
      Database: (
        <>
          <ellipse cx="12" cy="5" rx="9" ry="3" />
          <path d="M3 5v14a9 3 0 0 0 18 0V5" />
          <path d="M3 12a9 3 0 0 0 18 0" />
        </>
      ),
      Wrench: (
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
      ),
      Package: (
        <>
          <path d="M16.5 9.4 7.55 4.24" />
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="M3.29 7 12 12l8.71-5" />
          <path d="M12 22 12 12" />
        </>
      ),
      Users: (
        <>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </>
      ),
      Shield: (
        <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      ),
      ShoppingBag: (
        <>
          <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
          <path d="M3 6h18" />
          <path d="M16 10a4 4 0 0 1-8 0" />
        </>
      ),
      GraduationCap: (
        <>
          <path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" />
          <path d="M22 10v6" />
          <path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" />
        </>
      ),
      Apple: (
        <>
          <path d="M12 20.5c-3.3 0-5.5-2.4-5.5-5.7 0-2.9 1.9-5.3 4.3-5.3.6 0 1 .2 1.2.2.2 0 .6-.2 1.2-.2 2.4 0 4.3 2.4 4.3 5.3 0 3.3-2.2 5.7-5.5 5.7z" />
          <path d="M12 8.8c0-2.1 1.6-3.8 3.8-3.8 0 2.1-1.6 3.8-3.8 3.8z" />
        </>
      ),
      Android: (
        <>
          <path d="M5 16a7 7 0 0 1 14 0v.5H5V16z" />
          <line x1="6.5" x2="8.5" y1="6" y2="8.5" />
          <line x1="17.5" x2="15.5" y1="6" y2="8.5" />
          <circle cx="9.5" cy="12.5" r="0.75" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="12.5" r="0.75" fill="currentColor" stroke="none" />
        </>
      ),
      FlaskConical: (
        <>
          <path d="M10 2v7.5a2 2 0 0 1-.2.9L4.7 20.5a1 1 0 0 0 .9 1.5h12.8a1 1 0 0 0 .9-1.5l-5.1-10.1a2 2 0 0 1-.2-.9V2" />
          <path d="M8.5 2h7" />
          <path d="M7 16h10" />
        </>
      ),
      TestTube: (
        <>
          <path d="M14.5 2v17.5a2.5 2.5 0 0 1-5 0V2" />
          <path d="M8.5 2h7" />
          <path d="M14.5 16h-5" />
        </>
      ),
    }).map(([name, paths]) => [
      name,
      function CustomIcon({ className }: { className?: string }) {
        return (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
            aria-hidden
          >
            {paths}
          </svg>
        );
      },
    ]),
  );
