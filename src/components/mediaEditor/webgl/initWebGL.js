var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { mediaEditorAdjustmentConfig } from '@components/mediaEditor/adjustmentConfig';
import { initPositionBuffer, initTextureBuffer } from '@components/mediaEditor/webgl/initBuffers';
import { initShaderProgram } from '@components/mediaEditor/webgl/initShaderProgram';
import { loadTexture } from '@components/mediaEditor/webgl/loadTexture';
export function initWebGL(_a) {
    return __awaiter(this, arguments, void 0, function* ({ gl, mediaSrc, mediaType, videoTime, waitToSeek, middleware }) {
        const [{ vertexShaderSource, fragmentShaderSource }, { texture, media }] = yield Promise.all([
            import('./shaderSources'),
            loadTexture({ gl, mediaSrc, mediaType, videoTime, waitToSeek, middleware })
        ]);
        const shaderProgram = initShaderProgram(gl, vertexShaderSource, fragmentShaderSource);
        const buffers = {
            position: initPositionBuffer(gl, media.width, media.height),
            texture: initTextureBuffer(gl)
        };
        return {
            program: shaderProgram,
            buffers,
            media,
            texture,
            attribs: {
                vertexPosition: gl.getAttribLocation(shaderProgram, 'aVertexPosition'),
                textureCoord: gl.getAttribLocation(shaderProgram, 'aTextureCoord')
            },
            uniforms: Object.assign({ uSampler: gl.getUniformLocation(shaderProgram, 'uSampler'), uFlip: gl.getUniformLocation(shaderProgram, 'uFlip'), uAngle: gl.getUniformLocation(shaderProgram, 'uAngle'), uResolution: gl.getUniformLocation(shaderProgram, 'uResolution'), uTranslation: gl.getUniformLocation(shaderProgram, 'uTranslation'), uScale: gl.getUniformLocation(shaderProgram, 'uScale'), uImageSize: gl.getUniformLocation(shaderProgram, 'uImageSize') }, Object.fromEntries(mediaEditorAdjustmentConfig.map(({ uniform }) => [uniform, gl.getUniformLocation(shaderProgram, uniform)])))
        };
    });
}
