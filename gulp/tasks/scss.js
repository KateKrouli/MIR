import dartSass from 'sass';
import gulpSass from 'gulp-sass';
import rename from 'gulp-rename';

import cleanCss from 'gulp-clean-css';
import autoprefixer from 'gulp-autoprefixer';
import groupCssMediaQueries from 'gulp-group-css-media-queries';
import postcss from 'postcss';
import valueParser from 'postcss-value-parser';
import through2 from 'through2';

const sass = gulpSass(dartSass);

const getAdaptiveBaseWidth = (params) => {
    const hasMinimumWidth = /min-width\s*:\s*[\d.]+px/i.test(params);
    const maximumWidth = params.match(/max-width\s*:\s*([\d.]+)px/i);
    const baseWidth = Number(maximumWidth?.[1]);

    return hasMinimumWidth && baseWidth > 0 ? baseWidth : undefined;
};

const convertPixelsToVw = (value, baseWidth) => {
    let converted = false;
    const parsedValue = valueParser(value);

    parsedValue.walk((node) => {
        if (node.type === 'function' && node.value.toLowerCase() === 'url') {
            return false;
        }

        if (node.type !== 'word') {
            return undefined;
        }

        const pixelValue = node.value.match(/^(-?(?:\d+\.?\d*|\.\d+))px$/i);
        if (!pixelValue) {
            return undefined;
        }

        const vwValue = (Number(pixelValue[1]) * 100) / baseWidth;
        node.value = `${Number(vwValue.toFixed(6))}vw`;
        converted = true;
        return undefined;
    });

    return converted ? parsedValue.toString() : undefined;
};

const createAdaptiveRule = (node, baseWidth, insideKeyframes = false) => {
    if (node.type === 'decl') {
        const value = convertPixelsToVw(node.value, baseWidth);
        if (value !== undefined) {
            return node.clone({ value });
        }

        return insideKeyframes ? node.clone() : undefined;
    }

    if (!node.nodes?.length) {
        return undefined;
    }

    const clone = node.clone({ nodes: [] });
    const childInsideKeyframes = insideKeyframes
        || (node.type === 'atrule' && node.name.endsWith('keyframes'));
    node.nodes.forEach((child) => {
        const adaptiveChild = createAdaptiveRule(child, baseWidth, childInsideKeyframes);
        if (adaptiveChild) {
            clone.append(adaptiveChild);
        }
    });

    return clone.nodes?.length ? clone : undefined;
};

const createAdaptiveStyles = () => through2.obj((file, encoding, callback) => {
    if (!file.isBuffer()) {
        callback(new Error('SCSS compilation must produce a buffered CSS file.'));
        return;
    }

    try {
        const stylesheet = postcss.parse(file.contents.toString(), { from: file.path });
        const adaptiveQuery = stylesheet.nodes.find((node) => (
            node.type === 'atrule'
            && node.name === 'media'
            && getAdaptiveBaseWidth(node.params) !== undefined
        ));

        if (!adaptiveQuery) {
            throw new Error('Could not find a media query with both min-width and max-width in adaptive.scss.');
        }

        const baseWidth = getAdaptiveBaseWidth(adaptiveQuery.params);
        adaptiveQuery.removeAll();
        stylesheet.nodes.forEach((node) => {
            if (node !== adaptiveQuery) {
                const adaptiveNode = createAdaptiveRule(node, baseWidth);
                if (adaptiveNode) {
                    adaptiveQuery.append(adaptiveNode);
                }
            }
        });

        file.contents = Buffer.from(stylesheet.toString());
        callback(null, file);
    } catch (error) {
        callback(error);
    }
});

export const scss = () => {
    return app.gulp.src(app.path.src.scss, { sourcemaps: app.isDev })
        .pipe(app.plugins.plumber({
            errorHandler: function(err) {
                console.error('\n' + err.messageFormatted + '\n');
                this.emit('end');
            }
        }))
        .pipe(sass({
            outputStyle: 'expanded'
        }))
        .pipe(createAdaptiveStyles())
        .pipe(app.plugins.replace(/@img\//g, '../img/'))
        .pipe(
            app.plugins.if(
                app.isBuild,
                groupCssMediaQueries())
        )
        .pipe(
            app.plugins.if(
                app.isBuild,
                autoprefixer(
            {
                grid: true,
                overrideBrowserslist: ["last 3 versions"],
                cascade: true
            }
        ))
        )
        .pipe(app.gulp.dest(app.path.build.css))
        .pipe(
            app.plugins.if(
                app.isBuild,
                cleanCss())
        )
        .pipe(rename({
            extname: ".min.css"
        }))
        .pipe(app.gulp.dest(app.path.build.css))
        .pipe(app.plugins.browsersync.stream());
}