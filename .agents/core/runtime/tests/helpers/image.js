import {readFile} from 'node:fs/promises';

export async function samplePNG(){
  return process.env.KSF_TEST_IMAGE_PATH ? readFile(process.env.KSF_TEST_IMAGE_PATH) :
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4kSICAAM4AUHCA8l/AAAAAElFTkSuQmCC','base64');
}
