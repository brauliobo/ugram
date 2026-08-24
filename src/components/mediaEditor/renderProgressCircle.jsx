import { ProgressCircleSVG } from '@components/progressCircleSVG';
export default function RenderProgressCircle(props) {
    const [progress] = props.creationProgress;
    return (<div style={Object.assign({ display: 'flex', position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: '64px' }, {
            'background-color': 'rgba(0, 0, 0, .25)',
            'border-radius': '64px',
            'max-width': '80%',
            'max-height': '80%',
            'aspect-ratio': '1 / 1',
            'z-index': 2
        })}>
      <ProgressCircleSVG progress={progress()} strokeThickness={1 / 10} withText stroke='white'/>
    </div>);
}
