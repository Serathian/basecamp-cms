import * as migration_20261005_091006_clean_slate_initial_schema from './20261005_091006_clean_slate_initial_schema';
import * as migration_20261011_110908_add_nitf_collections from './20261011_110908_add_nitf_collections';
import * as migration_20261025_090908_fix_dispatches from './20261025_090908_fix_dispatches';
import * as migration_20261025_173500_add_location_capacity_fields from './20261025_173500_add_location_capacity_fields';
import * as migration_20261025_175000_add_location_parking_amenity from './20261025_175000_add_location_parking_amenity';
import * as migration_20261025_181200_add_dispatch_date_range from './20261025_181200_add_dispatch_date_range';
import * as migration_20261025_190500_add_dispatch_loadout from './20261025_190500_add_dispatch_loadout';
import * as migration_20261025_193200_add_dispatch_gpx_and_trail_geometry from './20261025_193200_add_dispatch_gpx_and_trail_geometry';
import * as migration_20261124_122407_add_s3_media_prefix from './20261124_122407_add_s3_media_prefix';
import * as migration_20261203_071026_add_nitf_publisher_role_and_api_key from './20261203_071026_add_nitf_publisher_role_and_api_key';
import * as migration_20261204_082000_split_gear_categories from './20261204_082000_split_gear_categories';
import * as migration_20261206_120000_add_nitf_gear_sets from './20261206_120000_add_nitf_gear_sets';
import * as migration_20261206_124500_add_field_pass from './20261206_124500_add_field_pass';
import * as migration_20261206_124945_add_affiliate_and_nitf_videos from './20261206_124945_add_affiliate_and_nitf_videos';
import * as migration_20261206_173000_add_gear_set_extra_items from './20261206_173000_add_gear_set_extra_items';
import * as migration_20261207_110840_add_gear_set_seasonal_items from './20261207_110840_add_gear_set_seasonal_items';
import * as migration_20261207_113843_add_loadout_gear_set_season_variant from './20261207_113843_add_loadout_gear_set_season_variant';
import * as migration_20261214_073328_add_gear_types_and_product_pages from './20261214_073328_add_gear_types_and_product_pages';
import * as migration_20261214_094500_add_location_video_and_hammock from './20261214_094500_add_location_video_and_hammock';
import * as migration_20261214_181000_refine_location_categories from './20261214_181000_refine_location_categories';
import * as migration_20261214_190000_refine_location_amenities from './20261214_190000_refine_location_amenities';
import * as migration_20261214_214600_add_location_picnic_table_amenity from './20261214_214600_add_location_picnic_table_amenity';
import * as migration_20261215_064608_add_loadout_hero_and_gallery from './20261215_064608_add_loadout_hero_and_gallery';
import * as migration_20261220_131435_make_dispatch_excerpt_optional from './20261220_131435_make_dispatch_excerpt_optional';
import * as migration_20261220_131500_add_location_forest_kitchen_amenity from './20261220_131500_add_location_forest_kitchen_amenity';
import * as migration_20261220_135636_add_nitf_media_image_sizes from './20261220_135636_add_nitf_media_image_sizes';
import * as migration_20261222_220500_field_pass_legal_and_gdpr from './20261222_220500_field_pass_legal_and_gdpr';
import * as migration_20261225_081500_add_nitf_trips from './20261225_081500_add_nitf_trips';
import * as migration_20261228_103000_add_location_local_name from './20261228_103000_add_location_local_name';
import * as migration_20261228_123000_add_dispatch_location_updates from './20261228_123000_add_dispatch_location_updates';

export const migrations = [
  {
    up: migration_20261005_091006_clean_slate_initial_schema.up,
    down: migration_20261005_091006_clean_slate_initial_schema.down,
    name: '20261005_091006_clean_slate_initial_schema',
  },
  {
    up: migration_20261011_110908_add_nitf_collections.up,
    down: migration_20261011_110908_add_nitf_collections.down,
    name: '20261011_110908_add_nitf_collections',
  },
  {
    up: migration_20261025_090908_fix_dispatches.up,
    down: migration_20261025_090908_fix_dispatches.down,
    name: '20261025_090908_fix_dispatches',
  },
  {
    up: migration_20261025_173500_add_location_capacity_fields.up,
    down: migration_20261025_173500_add_location_capacity_fields.down,
    name: '20261025_173500_add_location_capacity_fields',
  },
  {
    up: migration_20261025_175000_add_location_parking_amenity.up,
    down: migration_20261025_175000_add_location_parking_amenity.down,
    name: '20261025_175000_add_location_parking_amenity',
  },
  {
    up: migration_20261025_181200_add_dispatch_date_range.up,
    down: migration_20261025_181200_add_dispatch_date_range.down,
    name: '20261025_181200_add_dispatch_date_range',
  },
  {
    up: migration_20261025_190500_add_dispatch_loadout.up,
    down: migration_20261025_190500_add_dispatch_loadout.down,
    name: '20261025_190500_add_dispatch_loadout',
  },
  {
    up: migration_20261025_193200_add_dispatch_gpx_and_trail_geometry.up,
    down: migration_20261025_193200_add_dispatch_gpx_and_trail_geometry.down,
    name: '20261025_193200_add_dispatch_gpx_and_trail_geometry',
  },
  {
    up: migration_20261124_122407_add_s3_media_prefix.up,
    down: migration_20261124_122407_add_s3_media_prefix.down,
    name: '20261124_122407_add_s3_media_prefix',
  },
  {
    up: migration_20261203_071026_add_nitf_publisher_role_and_api_key.up,
    down: migration_20261203_071026_add_nitf_publisher_role_and_api_key.down,
    name: '20261203_071026_add_nitf_publisher_role_and_api_key',
  },
  {
    up: migration_20261204_082000_split_gear_categories.up,
    down: migration_20261204_082000_split_gear_categories.down,
    name: '20261204_082000_split_gear_categories',
  },
  {
    up: migration_20261206_120000_add_nitf_gear_sets.up,
    down: migration_20261206_120000_add_nitf_gear_sets.down,
    name: '20261206_120000_add_nitf_gear_sets',
  },
  {
    up: migration_20261206_124500_add_field_pass.up,
    down: migration_20261206_124500_add_field_pass.down,
    name: '20261206_124500_add_field_pass',
  },
  {
    up: migration_20261206_124945_add_affiliate_and_nitf_videos.up,
    down: migration_20261206_124945_add_affiliate_and_nitf_videos.down,
    name: '20261206_124945_add_affiliate_and_nitf_videos',
  },
  {
    up: migration_20261206_173000_add_gear_set_extra_items.up,
    down: migration_20261206_173000_add_gear_set_extra_items.down,
    name: '20261206_173000_add_gear_set_extra_items',
  },
  {
    up: migration_20261207_110840_add_gear_set_seasonal_items.up,
    down: migration_20261207_110840_add_gear_set_seasonal_items.down,
    name: '20261207_110840_add_gear_set_seasonal_items',
  },
  {
    up: migration_20261207_113843_add_loadout_gear_set_season_variant.up,
    down: migration_20261207_113843_add_loadout_gear_set_season_variant.down,
    name: '20261207_113843_add_loadout_gear_set_season_variant',
  },
  {
    up: migration_20261214_073328_add_gear_types_and_product_pages.up,
    down: migration_20261214_073328_add_gear_types_and_product_pages.down,
    name: '20261214_073328_add_gear_types_and_product_pages',
  },
  {
    up: migration_20261214_094500_add_location_video_and_hammock.up,
    down: migration_20261214_094500_add_location_video_and_hammock.down,
    name: '20261214_094500_add_location_video_and_hammock',
  },
  {
    up: migration_20261214_181000_refine_location_categories.up,
    down: migration_20261214_181000_refine_location_categories.down,
    name: '20261214_181000_refine_location_categories',
  },
  {
    up: migration_20261214_190000_refine_location_amenities.up,
    down: migration_20261214_190000_refine_location_amenities.down,
    name: '20261214_190000_refine_location_amenities',
  },
  {
    up: migration_20261214_214600_add_location_picnic_table_amenity.up,
    down: migration_20261214_214600_add_location_picnic_table_amenity.down,
    name: '20261214_214600_add_location_picnic_table_amenity',
  },
  {
    up: migration_20261215_064608_add_loadout_hero_and_gallery.up,
    down: migration_20261215_064608_add_loadout_hero_and_gallery.down,
    name: '20261215_064608_add_loadout_hero_and_gallery',
  },
  {
    up: migration_20261220_131435_make_dispatch_excerpt_optional.up,
    down: migration_20261220_131435_make_dispatch_excerpt_optional.down,
    name: '20261220_131435_make_dispatch_excerpt_optional',
  },
  {
    up: migration_20261220_131500_add_location_forest_kitchen_amenity.up,
    down: migration_20261220_131500_add_location_forest_kitchen_amenity.down,
    name: '20261220_131500_add_location_forest_kitchen_amenity',
  },
  {
    up: migration_20261220_135636_add_nitf_media_image_sizes.up,
    down: migration_20261220_135636_add_nitf_media_image_sizes.down,
    name: '20261220_135636_add_nitf_media_image_sizes'
  },
  {
    up: migration_20261222_220500_field_pass_legal_and_gdpr.up,
    down: migration_20261222_220500_field_pass_legal_and_gdpr.down,
    name: '20261222_220500_field_pass_legal_and_gdpr',
  },
  {
    up: migration_20261225_081500_add_nitf_trips.up,
    down: migration_20261225_081500_add_nitf_trips.down,
    name: '20261225_081500_add_nitf_trips',
  },
  {
    up: migration_20261228_103000_add_location_local_name.up,
    down: migration_20261228_103000_add_location_local_name.down,
    name: '20261228_103000_add_location_local_name',
  },
  {
    up: migration_20261228_123000_add_dispatch_location_updates.up,
    down: migration_20261228_123000_add_dispatch_location_updates.down,
    name: '20261228_123000_add_dispatch_location_updates',
  },
];
