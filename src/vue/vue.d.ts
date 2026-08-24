declare module '*.vue' {
  import type {DefineComponent} from 'vue';

  const component: DefineComponent;
  export default component;
}

declare namespace NodeJS {
  type Timeout = ReturnType<typeof setTimeout>;
}
