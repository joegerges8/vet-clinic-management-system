/**
 * Small drawn cat or dog face, so staff see the species at a glance. One drawing per species
 * (we do not know the pet's looks); decorative, so always show the species or name as text too.
 */
export function PetFace({ species, className = "size-11" }: { species: string; className?: string }) {
  const cat = species === "cat";
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={`shrink-0 rounded-full bg-secondary ${className}`}>
      {cat && <path d="M14 27 L15 9 L28 18 Z M50 27 L49 9 L36 18 Z" fill="#4b5563" />}
      <ellipse cx="32" cy="36" rx="19" ry="18" fill={cat ? "#6b7280" : "#c98a4b"} />
      {cat ? (
        <path
          d="M9 38 L20 40 M9 45 L20 43 M55 38 L44 40 M55 45 L44 43"
          stroke="#fff"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity=".8"
        />
      ) : (
        <>
          <path
            d="M18 20 C8 18 6 32 10 42 C15 45 19 36 20 27 Z M46 20 C56 18 58 32 54 42 C49 45 45 36 44 27 Z"
            fill="#7a4a22"
          />
          <ellipse cx="32" cy="42" rx="10" ry="8" fill="#fff" opacity=".75" />
        </>
      )}
      <circle cx="25" cy="33" r="2.8" fill={cat ? "#fde68a" : "#1c1917"} />
      <circle cx="39" cy="33" r="2.8" fill={cat ? "#fde68a" : "#1c1917"} />
      <path d="M28.5 39 H35.5 L32 43 Z" fill={cat ? "#f4a3a3" : "#1c1917"} />
    </svg>
  );
}

/** "Cat" or "Dog", as written on screen. */
export function speciesLabel(species: string): string {
  return species === "cat" ? "Cat" : "Dog";
}
