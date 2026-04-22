/**
 * Vite plugin — exposes POST /api/save-cover to fetch and store book cover images locally.
 * Used when users add books from search; keeps covers in public/book-covers/.
 */
import type { Plugin } from 'vite';
export declare function saveCoverPlugin(): Plugin;
