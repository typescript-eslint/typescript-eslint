type ComponentTwoProps = {
  c: boolean;
  d: string;
};

const props: ComponentTwoProps = { c: true, d: '' };

if (props.c) {
  console.log(props.d);
}