import React from 'react';

interface StarRatingProps {
    stars: number; // 1-5 integers only
    animated?: boolean;
    size?: number;
}

/**
 * Compact Star Rating Display Component
 *
 * Uses theme-consistent amber fill for earned stars and subtle hairline
 * outline for remaining stars, without heavy glowing shadows.
 */
export const StarRating: React.FC<StarRatingProps> = ({
    stars,
    animated = false,
    size = 28,
}) => {
    return (
        <div
            className="flex items-center gap-2 justify-center"
            role="img"
            aria-label={`${stars} out of 5 stars`}
        >
            {[1, 2, 3, 4, 5].map((i) => (
                <Star
                    key={i}
                    filled={i <= stars}
                    delay={animated ? (i - 1) * 90 : 0}
                    animated={animated}
                    size={size}
                />
            ))}
        </div>
    );
};

interface StarProps {
    filled: boolean;
    delay: number;
    animated: boolean;
    size: number;
}

const Star: React.FC<StarProps> = ({ filled, delay, animated, size }) => {
    return (
        <div
            className="relative flex items-center justify-center"
            style={{
                animation: animated
                    ? filled
                        ? `results-star-pop 0.35s cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms both`
                        : `results-star-fade 0.25s ease ${delay}ms both`
                    : 'none',
            }}
        >
            <svg
                width={size}
                height={size}
                viewBox="0 0 24 24"
                aria-hidden="true"
            >
                {filled ? (
                    <path
                        d="M12 2.4l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.29l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"
                        fill="#f59e0b"
                        stroke="#d97706"
                        strokeWidth="1"
                        strokeLinejoin="round"
                    />
                ) : (
                    <path
                        d="M12 2.4l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.29l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"
                        fill="var(--bg-surface)"
                        stroke="var(--border-strong)"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                    />
                )}
            </svg>
        </div>
    );
};
