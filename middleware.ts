import {
  createD3Middleware,
  config as d3Config,
} from '@d3-inc/d3-dna-vercel-middleware';

export const config = {
  ...d3Config,
  runtime: 'nodejs',
};

export default createD3Middleware();
