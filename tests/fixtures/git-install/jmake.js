export default async function ({use, target}) {
  const {binary, gcc} = await use('@jmake/c');
  target('hello', binary({toolchain: gcc(), files: ['main.c']}));
}
