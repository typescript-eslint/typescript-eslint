// THIS CODE WAS AUTOMATICALLY GENERATED
// DO NOT EDIT THIS CODE BY HAND
// RUN THE FOLLOWING COMMAND FROM THE WORKSPACE ROOT TO REGENERATE:
// npx nx generate-lib repo

import type { LibDefinition } from '../variable';

import { decorators } from './decorators';
import { decorators_legacy } from './decorators.legacy';
import { dom } from './dom';
import { dom_asynciterable } from './dom.asynciterable';
import { dom_iterable } from './dom.iterable';
import { es5 } from './es5';
import { es6 } from './es6';
import { es7 } from './es7';
import { es2015 } from './es2015';
import { es2015_collection } from './es2015.collection';
import { es2015_core } from './es2015.core';
import { es2015_generator } from './es2015.generator';
import { es2015_iterable } from './es2015.iterable';
import { es2015_promise } from './es2015.promise';
import { es2015_proxy } from './es2015.proxy';
import { es2015_reflect } from './es2015.reflect';
import { es2015_symbol } from './es2015.symbol';
import { es2015_symbol_wellknown } from './es2015.symbol.wellknown';
import { es2016 } from './es2016';
import { es2016_array_include } from './es2016.array.include';
import { es2016_full } from './es2016.full';
import { es2016_intl } from './es2016.intl';
import { es2017 } from './es2017';
import { es2017_arraybuffer } from './es2017.arraybuffer';
import { es2017_date } from './es2017.date';
import { es2017_full } from './es2017.full';
import { es2017_intl } from './es2017.intl';
import { es2017_object } from './es2017.object';
import { es2017_sharedmemory } from './es2017.sharedmemory';
import { es2017_string } from './es2017.string';
import { es2017_typedarrays } from './es2017.typedarrays';
import { es2018 } from './es2018';
import { es2018_asyncgenerator } from './es2018.asyncgenerator';
import { es2018_asynciterable } from './es2018.asynciterable';
import { es2018_full } from './es2018.full';
import { es2018_intl } from './es2018.intl';
import { es2018_promise } from './es2018.promise';
import { es2018_regexp } from './es2018.regexp';
import { es2019 } from './es2019';
import { es2019_array } from './es2019.array';
import { es2019_full } from './es2019.full';
import { es2019_intl } from './es2019.intl';
import { es2019_object } from './es2019.object';
import { es2019_string } from './es2019.string';
import { es2019_symbol } from './es2019.symbol';
import { es2020 } from './es2020';
import { es2020_bigint } from './es2020.bigint';
import { es2020_date } from './es2020.date';
import { es2020_full } from './es2020.full';
import { es2020_intl } from './es2020.intl';
import { es2020_number } from './es2020.number';
import { es2020_promise } from './es2020.promise';
import { es2020_sharedmemory } from './es2020.sharedmemory';
import { es2020_string } from './es2020.string';
import { es2020_symbol_wellknown } from './es2020.symbol.wellknown';
import { es2021 } from './es2021';
import { es2021_full } from './es2021.full';
import { es2021_intl } from './es2021.intl';
import { es2021_promise } from './es2021.promise';
import { es2021_string } from './es2021.string';
import { es2021_weakref } from './es2021.weakref';
import { es2022 } from './es2022';
import { es2022_array } from './es2022.array';
import { es2022_error } from './es2022.error';
import { es2022_full } from './es2022.full';
import { es2022_intl } from './es2022.intl';
import { es2022_object } from './es2022.object';
import { es2022_regexp } from './es2022.regexp';
import { es2022_sharedmemory } from './es2022.sharedmemory';
import { es2022_string } from './es2022.string';
import { es2023 } from './es2023';
import { es2023_array } from './es2023.array';
import { es2023_collection } from './es2023.collection';
import { es2023_full } from './es2023.full';
import { es2023_intl } from './es2023.intl';
import { es2024 } from './es2024';
import { es2024_arraybuffer } from './es2024.arraybuffer';
import { es2024_collection } from './es2024.collection';
import { es2024_full } from './es2024.full';
import { es2024_object } from './es2024.object';
import { es2024_promise } from './es2024.promise';
import { es2024_regexp } from './es2024.regexp';
import { es2024_sharedmemory } from './es2024.sharedmemory';
import { es2024_string } from './es2024.string';
import { es2025 } from './es2025';
import { es2025_collection } from './es2025.collection';
import { es2025_float16 } from './es2025.float16';
import { es2025_full } from './es2025.full';
import { es2025_intl } from './es2025.intl';
import { es2025_iterator } from './es2025.iterator';
import { es2025_promise } from './es2025.promise';
import { es2025_regexp } from './es2025.regexp';
import { es2026 } from './es2026';
import { es2026_array } from './es2026.array';
import { es2026_collection } from './es2026.collection';
import { es2026_error } from './es2026.error';
import { es2026_full } from './es2026.full';
import { es2026_iterator } from './es2026.iterator';
import { es2026_json } from './es2026.json';
import { es2026_math } from './es2026.math';
import { es2026_typedarrays } from './es2026.typedarrays';
import { esnext } from './esnext';
import { esnext_array } from './esnext.array';
import { esnext_asynciterable } from './esnext.asynciterable';
import { esnext_bigint } from './esnext.bigint';
import { esnext_collection } from './esnext.collection';
import { esnext_date } from './esnext.date';
import { esnext_decorators } from './esnext.decorators';
import { esnext_disposable } from './esnext.disposable';
import { esnext_error } from './esnext.error';
import { esnext_float16 } from './esnext.float16';
import { esnext_full } from './esnext.full';
import { esnext_intl } from './esnext.intl';
import { esnext_iterator } from './esnext.iterator';
import { esnext_modulesource } from './esnext.modulesource';
import { esnext_object } from './esnext.object';
import { esnext_promise } from './esnext.promise';
import { esnext_regexp } from './esnext.regexp';
import { esnext_sharedmemory } from './esnext.sharedmemory';
import { esnext_string } from './esnext.string';
import { esnext_symbol } from './esnext.symbol';
import { esnext_temporal } from './esnext.temporal';
import { esnext_typedarrays } from './esnext.typedarrays';
import { esnext_weakref } from './esnext.weakref';
import { lib as libBase } from './lib';
import { scripthost } from './scripthost';
import { webworker } from './webworker';
import { webworker_asynciterable } from './webworker.asynciterable';
import { webworker_importscripts } from './webworker.importscripts';
import { webworker_iterable } from './webworker.iterable';

export const lib: ReadonlyMap<string, LibDefinition> = new Map<
  string,
  LibDefinition
>([
  ['es5', es5],
  ['es6', es6],
  ['es2015', es2015],
  ['es7', es7],
  ['es2016', es2016],
  ['es2017', es2017],
  ['es2018', es2018],
  ['es2019', es2019],
  ['es2020', es2020],
  ['es2021', es2021],
  ['es2022', es2022],
  ['es2023', es2023],
  ['es2024', es2024],
  ['es2025', es2025],
  ['esnext', esnext],
  ['dom', dom],
  ['dom.iterable', dom_iterable],
  ['dom.asynciterable', dom_asynciterable],
  ['webworker', webworker],
  ['webworker.importscripts', webworker_importscripts],
  ['webworker.iterable', webworker_iterable],
  ['webworker.asynciterable', webworker_asynciterable],
  ['scripthost', scripthost],
  ['es2015.core', es2015_core],
  ['es2015.collection', es2015_collection],
  ['es2015.generator', es2015_generator],
  ['es2015.iterable', es2015_iterable],
  ['es2015.promise', es2015_promise],
  ['es2015.proxy', es2015_proxy],
  ['es2015.reflect', es2015_reflect],
  ['es2015.symbol', es2015_symbol],
  ['es2015.symbol.wellknown', es2015_symbol_wellknown],
  ['es2016.array.include', es2016_array_include],
  ['es2016.intl', es2016_intl],
  ['es2017.arraybuffer', es2017_arraybuffer],
  ['es2017.date', es2017_date],
  ['es2017.object', es2017_object],
  ['es2017.sharedmemory', es2017_sharedmemory],
  ['es2017.string', es2017_string],
  ['es2017.intl', es2017_intl],
  ['es2017.typedarrays', es2017_typedarrays],
  ['es2018.asyncgenerator', es2018_asyncgenerator],
  ['es2018.asynciterable', es2018_asynciterable],
  ['es2018.intl', es2018_intl],
  ['es2018.promise', es2018_promise],
  ['es2018.regexp', es2018_regexp],
  ['es2019.array', es2019_array],
  ['es2019.object', es2019_object],
  ['es2019.string', es2019_string],
  ['es2019.symbol', es2019_symbol],
  ['es2019.intl', es2019_intl],
  ['es2020.bigint', es2020_bigint],
  ['es2020.date', es2020_date],
  ['es2020.promise', es2020_promise],
  ['es2020.sharedmemory', es2020_sharedmemory],
  ['es2020.string', es2020_string],
  ['es2020.symbol.wellknown', es2020_symbol_wellknown],
  ['es2020.intl', es2020_intl],
  ['es2020.number', es2020_number],
  ['es2021.promise', es2021_promise],
  ['es2021.string', es2021_string],
  ['es2021.weakref', es2021_weakref],
  ['es2021.intl', es2021_intl],
  ['es2022.array', es2022_array],
  ['es2022.error', es2022_error],
  ['es2022.intl', es2022_intl],
  ['es2022.object', es2022_object],
  ['es2022.string', es2022_string],
  ['es2022.regexp', es2022_regexp],
  ['es2023.array', es2023_array],
  ['es2023.collection', es2023_collection],
  ['es2023.intl', es2023_intl],
  ['es2024.arraybuffer', es2024_arraybuffer],
  ['es2024.collection', es2024_collection],
  ['es2024.object', es2024_object],
  ['es2024.promise', es2024_promise],
  ['es2024.regexp', es2024_regexp],
  ['es2024.sharedmemory', es2024_sharedmemory],
  ['es2024.string', es2024_string],
  ['es2025.collection', es2025_collection],
  ['es2025.float16', es2025_float16],
  ['es2025.intl', es2025_intl],
  ['es2025.iterator', es2025_iterator],
  ['es2025.promise', es2025_promise],
  ['es2025.regexp', es2025_regexp],
  ['esnext.asynciterable', esnext_asynciterable],
  ['esnext.symbol', esnext_symbol],
  ['esnext.bigint', esnext_bigint],
  ['esnext.weakref', esnext_weakref],
  ['esnext.object', esnext_object],
  ['esnext.regexp', esnext_regexp],
  ['esnext.string', esnext_string],
  ['esnext.float16', esnext_float16],
  ['esnext.iterator', esnext_iterator],
  ['esnext.promise', esnext_promise],
  ['esnext.array', esnext_array],
  ['esnext.collection', esnext_collection],
  ['esnext.date', esnext_date],
  ['esnext.decorators', esnext_decorators],
  ['esnext.disposable', esnext_disposable],
  ['esnext.error', esnext_error],
  ['esnext.intl', esnext_intl],
  ['esnext.sharedmemory', esnext_sharedmemory],
  ['esnext.temporal', esnext_temporal],
  ['esnext.typedarrays', esnext_typedarrays],
  ['decorators', decorators],
  ['decorators.legacy', decorators_legacy],
  ['es2016.full', es2016_full],
  ['es2017.full', es2017_full],
  ['es2018.full', es2018_full],
  ['es2019.full', es2019_full],
  ['es2020.full', es2020_full],
  ['es2021.full', es2021_full],
  ['es2022.full', es2022_full],
  ['es2023.full', es2023_full],
  ['es2024.full', es2024_full],
  ['es2025.full', es2025_full],
  ['es2026.array', es2026_array],
  ['es2026.collection', es2026_collection],
  ['es2026', es2026],
  ['es2026.error', es2026_error],
  ['es2026.full', es2026_full],
  ['es2026.iterator', es2026_iterator],
  ['es2026.json', es2026_json],
  ['es2026.math', es2026_math],
  ['es2026.typedarrays', es2026_typedarrays],
  ['esnext.full', esnext_full],
  ['esnext.modulesource', esnext_modulesource],
  ['es2022.sharedmemory', es2022_sharedmemory],
  ['lib', libBase],
]);
