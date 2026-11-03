/// <reference types="astro/client" />
// Locals: <Img priority> кладёт preload LCP, Head выводит его в <head> (60 §60.5)
declare namespace App {
  interface Locals {
    preload?: import('./lib/images').Preload[];
  }
}
