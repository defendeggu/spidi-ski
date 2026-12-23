import { describe } from 'vitest';
import { testOpponents } from '../testOpponents';
import { TRACKS } from '../tracks/index';

describe('computer opponents', () => testOpponents(TRACKS.filter((t) => t.geo && t.id !== 'lauberhorn' && t.id !== 'streif')));
