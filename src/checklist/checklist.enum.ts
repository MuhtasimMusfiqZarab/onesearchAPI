import { registerEnumType } from '@nestjs/graphql';

export enum ChecklistPlatform {
  Youtube = 'Youtube',
  Linkedin = 'Linkedin',
  Google = 'Google',
}

registerEnumType(ChecklistPlatform, { name: 'ChecklistPlatform' });
