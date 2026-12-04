/**
 * Real customer quotes for the homepage. The section stays hidden while this list is empty.
 * Only add genuine quotes, with the customer's permission, exactly as they said them.
 */
export interface Testimonial {
  quote: string;
  name: string;
  shop: string;
  town: string;
}

export const TESTIMONIALS: Testimonial[] = [];
