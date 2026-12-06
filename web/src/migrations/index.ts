import * as migration_20261202_065850_initial from './20261202_065850_initial';
import * as migration_20261202_075748_content_workflow from './20261202_075748_content_workflow';
import * as migration_20261202_083550_templates_synonyms from './20261202_083550_templates_synonyms';
import * as migration_20261203_014433_media_text from './20261203_014433_media_text';
import * as migration_20261204_021953_api_tokens from './20261204_021953_api_tokens';
import * as migration_20261204_023745_source_refs from './20261204_023745_source_refs';
import * as migration_20261206_042755_ratings_views from './20261206_042755_ratings_views';
import * as migration_20261206_060058_search_logs from './20261206_060058_search_logs';

export const migrations = [
  {
    up: migration_20261202_065850_initial.up,
    down: migration_20261202_065850_initial.down,
    name: '20261202_065850_initial',
  },
  {
    up: migration_20261202_075748_content_workflow.up,
    down: migration_20261202_075748_content_workflow.down,
    name: '20261202_075748_content_workflow',
  },
  {
    up: migration_20261202_083550_templates_synonyms.up,
    down: migration_20261202_083550_templates_synonyms.down,
    name: '20261202_083550_templates_synonyms',
  },
  {
    up: migration_20261203_014433_media_text.up,
    down: migration_20261203_014433_media_text.down,
    name: '20261203_014433_media_text',
  },
  {
    up: migration_20261204_021953_api_tokens.up,
    down: migration_20261204_021953_api_tokens.down,
    name: '20261204_021953_api_tokens',
  },
  {
    up: migration_20261204_023745_source_refs.up,
    down: migration_20261204_023745_source_refs.down,
    name: '20261204_023745_source_refs',
  },
  {
    up: migration_20261206_042755_ratings_views.up,
    down: migration_20261206_042755_ratings_views.down,
    name: '20261206_042755_ratings_views',
  },
  {
    up: migration_20261206_060058_search_logs.up,
    down: migration_20261206_060058_search_logs.down,
    name: '20261206_060058_search_logs'
  },
];
