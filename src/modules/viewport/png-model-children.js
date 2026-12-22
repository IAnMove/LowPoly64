// Objects that the user attached to a model made from a PNG. They are saved
// apart, because the model itself is built again from its image.
import { isValidAgentId } from '../agent/agent-object-ids.js';

export const MAX_PNG_CHILDREN = 400;

export const PNG_MODEL_GENERATED_ROLES = new Set(['surface', 'sides']);

const PNG_MODEL_GENERATED_OWNED_USER_DATA_KEYS = new Set([
  'name',
  'pngModelRole',
  'geometryType',
  'geometryParams',
  'texture',
  'textureEnabled',
  'colorBeforeTexture',
  'textureTransform',
]);

const PNG_MODEL_METADATA_MAX_DEPTH = 6;

const PNG_MODEL_METADATA_MAX_ENTRIES = 256;

const PNG_MODEL_METADATA_MAX_KEYS = 64;

const PNG_MODEL_METADATA_MAX_STRING_LENGTH = 16384;

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clonePngExternalMetadataValue(value, depth = 0, seen = new WeakSet()) {
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    return value.length <= PNG_MODEL_METADATA_MAX_STRING_LENGTH ? value : undefined;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (depth >= PNG_MODEL_METADATA_MAX_DEPTH || !value || typeof value !== 'object') {
    return undefined;
  }
  if (seen.has(value)) return undefined;
  seen.add(value);
  let cloned;
  if (Array.isArray(value)) {
    if (value.length > PNG_MODEL_METADATA_MAX_ENTRIES) {
      seen.delete(value);
      return undefined;
    }
    cloned = value
      .map((entry) => clonePngExternalMetadataValue(entry, depth + 1, seen))
      .filter((entry) => entry !== undefined);
  } else if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length > PNG_MODEL_METADATA_MAX_KEYS) {
      seen.delete(value);
      return undefined;
    }
    cloned = {};
    entries.forEach(([key, entry]) => {
      const next = clonePngExternalMetadataValue(entry, depth + 1, seen);
      if (next !== undefined) cloned[key] = next;
    });
  }
  seen.delete(value);
  return cloned;
}

function clonePngGeneratedExternalUserData(userData = {}) {
  const cloned = {};
  Object.entries(userData).forEach(([key, value]) => {
    if (
      PNG_MODEL_GENERATED_OWNED_USER_DATA_KEYS.has(key)
      || Object.keys(cloned).length >= PNG_MODEL_METADATA_MAX_KEYS
    ) return;
    const next = clonePngExternalMetadataValue(value);
    if (next !== undefined) cloned[key] = next;
  });
  return cloned;
}

function validatePngExternalMetadataValue(value, depth = 0, forbidOwnedKeys = false) {
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'string') return value.length <= PNG_MODEL_METADATA_MAX_STRING_LENGTH;
  if (typeof value === 'number') return Number.isFinite(value);
  if (depth >= PNG_MODEL_METADATA_MAX_DEPTH || !value || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.length <= PNG_MODEL_METADATA_MAX_ENTRIES
      && value.every((entry) => validatePngExternalMetadataValue(entry, depth + 1, false));
  }
  if (!isPlainObject(value)) return false;
  const entries = Object.entries(value);
  return entries.length <= PNG_MODEL_METADATA_MAX_KEYS
    && entries.every(([key, entry]) => (
      (!forbidOwnedKeys || !PNG_MODEL_GENERATED_OWNED_USER_DATA_KEYS.has(key))
      && validatePngExternalMetadataValue(entry, depth + 1, false)
    ));
}

export function validatePngGeneratedChildMetadata(metadata) {
  if (metadata === undefined) return true;
  if (!isPlainObject(metadata)) return false;
  const entries = Object.entries(metadata);
  return entries.length <= PNG_MODEL_GENERATED_ROLES.size
    && entries.every(([role, userData]) => (
      PNG_MODEL_GENERATED_ROLES.has(role)
      && isPlainObject(userData)
      && (userData.agentId === undefined || isValidAgentId(userData.agentId))
      && validatePngExternalMetadataValue(userData, 0, true)
    ));
}

export function serializePngGeneratedChildMetadata(group) {
  const metadata = {};
  group.children.forEach((child) => {
    const role = child.userData?.pngModelRole;
    if (!PNG_MODEL_GENERATED_ROLES.has(role) || metadata[role]) return;
    const external = clonePngGeneratedExternalUserData(child.userData);
    if (Object.keys(external).length > 0) metadata[role] = external;
  });
  return Object.keys(metadata).length > 0 ? metadata : null;
}

export function applyPngGeneratedChildMetadata(group, metadata) {
  if (!validatePngGeneratedChildMetadata(metadata)) return;
  Object.entries(metadata || {}).forEach(([role, userData]) => {
    const child = group.children.find((candidate) => candidate.userData?.pngModelRole === role);
    if (!child) return;
    Object.assign(child.userData, clonePngGeneratedExternalUserData(userData));
  });
}
