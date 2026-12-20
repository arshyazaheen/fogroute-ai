import { isDynamoConfigured } from '../config/env.js';
import { log } from '../services/logger.js';
import { DynamoRepository } from './dynamoRepository.js';
import { LocalJsonRepository } from './localRepository.js';
import type { DataRepository } from './types.js';

let singleton: DataRepository | null = null;

export function getRepository(): DataRepository {
  if (!singleton) {
    if (isDynamoConfigured()) {
      singleton = new DynamoRepository();
      log('INFO', 'Using Amazon DynamoDB repository');
    } else {
      singleton = new LocalJsonRepository();
      log('INFO', 'Using local JSON dev repository (AWS DynamoDB not configured in this environment)');
    }
  }
  return singleton;
}
